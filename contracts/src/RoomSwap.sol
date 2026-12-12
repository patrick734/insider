// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {SafeCast} from "@uniswap/v4-core/src/libraries/SafeCast.sol";
import {SplitterFactory} from "./RoomFeeSplitter.sol";

/// @notice In-app trading of a room's coin on Elysium, straight through the coin's Montra pool (Uniswap v4, native
/// HYPE against the coin). A fee in HYPE goes to the room host's fee splitter, which shares it between the host, the
/// host's key holders and the treasury. Every trade emits `Swapped` with the amounts that actually moved, so the app's
/// verified PnL reads them from the chain instead of trusting what a browser reports.
contract RoomSwap is IUnlockCallback, ReentrancyGuard, Ownable2Step {
    using SafeERC20 for IERC20;

    /// @notice The fee can never be set above 2%.
    uint16 public constant MAX_FEE_BPS = 200;

    IPoolManager public immutable poolManager;
    IHooks public immutable hooks;
    uint24 public immutable poolFee;
    int24 public immutable tickSpacing;
    SplitterFactory public immutable splitters;

    /// @notice Fee on each trade, in basis points of the HYPE side.
    uint16 public feeBps;

    struct Job {
        address coin;
        bool buy;
        uint256 amountIn;
        address recipient;
        bool quoting;
    }

    event Swapped(
        address indexed host,
        address indexed trader,
        address indexed coin,
        bool buy,
        uint256 hypeAmount,
        uint256 coinAmount,
        uint256 fee
    );
    event FeeSet(uint16 feeBps);

    error NotPoolManager();
    error Expired();
    error NoHost();
    error NothingIn();
    error TooLittleOut(uint256 out, uint256 minOut);
    error FeeTooHigh();
    error TransferFailed();
    error QuoteResult(uint256 paid, uint256 out);

    constructor(
        address owner_,
        IPoolManager poolManager_,
        IHooks hooks_,
        uint24 poolFee_,
        int24 tickSpacing_,
        SplitterFactory splitters_,
        uint16 feeBps_
    ) Ownable(owner_) {
        poolManager = poolManager_;
        hooks = hooks_;
        poolFee = poolFee_;
        tickSpacing = tickSpacing_;
        splitters = splitters_;
        _setFee(feeBps_);
    }

    /// @notice Only the pool manager sends HYPE here (proceeds of a sell, taken before they're paid out).
    receive() external payable {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
    }

    /// @notice Buy `coin` with the HYPE sent. The fee comes off the top; the coin goes straight to the caller.
    /// Any HYPE the pool couldn't use (it ran out of liquidity at the price limit) is refunded.
    function buy(address coin, address host, uint256 minOut, uint256 deadline) external payable nonReentrant returns (uint256 out) {
        if (block.timestamp > deadline) revert Expired();
        if (host == address(0)) revert NoHost();
        if (msg.value == 0) revert NothingIn();
        uint256 fee = (msg.value * feeBps) / 10_000;
        uint256 paid;
        (paid, out) = _swap(Job({coin: coin, buy: true, amountIn: msg.value - fee, recipient: msg.sender, quoting: false}));
        if (out < minOut) revert TooLittleOut(out, minOut);
        // Charge the fee only on what was actually swapped.
        if (paid < msg.value - fee) fee = (paid * feeBps) / (10_000 - feeBps);
        if (fee != 0) _send(splitters.predict(host), fee);
        uint256 refund = msg.value - fee - paid;
        if (refund != 0) _send(msg.sender, refund);
        emit Swapped(host, msg.sender, coin, true, paid + fee, out, fee);
    }

    /// @notice Sell `amountIn` of `coin` (approve this contract first). The fee comes off the HYPE received.
    function sell(address coin, address host, uint256 amountIn, uint256 minOut, uint256 deadline) external nonReentrant returns (uint256 out) {
        if (block.timestamp > deadline) revert Expired();
        if (host == address(0)) revert NoHost();
        if (amountIn == 0) revert NothingIn();
        // Count what arrived, in case the coin takes something on transfer.
        uint256 before = IERC20(coin).balanceOf(address(this));
        IERC20(coin).safeTransferFrom(msg.sender, address(this), amountIn);
        uint256 got = IERC20(coin).balanceOf(address(this)) - before;
        (uint256 paid, uint256 gross) = _swap(Job({coin: coin, buy: false, amountIn: got, recipient: address(this), quoting: false}));
        uint256 fee = (gross * feeBps) / 10_000;
        out = gross - fee;
        if (out < minOut) revert TooLittleOut(out, minOut);
        if (fee != 0) _send(splitters.predict(host), fee);
        _send(msg.sender, out);
        if (got > paid) IERC20(coin).safeTransfer(msg.sender, got - paid);
        emit Swapped(host, msg.sender, coin, false, out, paid, fee);
    }

    /// @notice What a trade would give right now, after the fee: coin for a buy of `amount` HYPE, HYPE for a sell of
    /// `amount` coin. Meant for eth_call; it simulates the swap and undoes it.
    function quote(address coin, bool isBuy, uint256 amount) external returns (uint256 out) {
        uint256 amountIn = isBuy ? amount - (amount * feeBps) / 10_000 : amount;
        try this.quoteRaw(coin, isBuy, amountIn) {}
        catch (bytes memory err) {
            if (err.length != 68 || bytes4(err) != QuoteResult.selector) {
                assembly {
                    revert(add(err, 32), mload(err))
                }
            }
            uint256 raw;
            assembly {
                raw := mload(add(err, 68))
            }
            out = isBuy ? raw : raw - (raw * feeBps) / 10_000;
        }
    }

    /// @dev Always reverts with QuoteResult(paid, out). External only so `quote` can catch it.
    function quoteRaw(address coin, bool isBuy, uint256 amountIn) external {
        _swap(Job({coin: coin, buy: isBuy, amountIn: amountIn, recipient: address(this), quoting: true}));
    }

    function keyFor(address coin) public view returns (PoolKey memory) {
        return PoolKey({currency0: Currency.wrap(address(0)), currency1: Currency.wrap(coin), fee: poolFee, tickSpacing: tickSpacing, hooks: hooks});
    }

    function setFee(uint16 feeBps_) external onlyOwner {
        _setFee(feeBps_);
    }

    function _setFee(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }

    function _swap(Job memory job) private returns (uint256 paid, uint256 out) {
        return abi.decode(poolManager.unlock(abi.encode(job)), (uint256, uint256));
    }

    /// @inheritdoc IUnlockCallback
    /// @dev HYPE is currency0, the coin currency1. A buy is zeroForOne, a sell oneForZero; both exact input.
    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        Job memory j = abi.decode(data, (Job));
        PoolKey memory key = keyFor(j.coin);
        BalanceDelta delta = poolManager.swap(
            key,
            SwapParams({
                zeroForOne: j.buy,
                amountSpecified: -SafeCast.toInt256(j.amountIn),
                sqrtPriceLimitX96: j.buy ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
            }),
            ""
        );
        (int128 inDelta, int128 outDelta) = j.buy ? (delta.amount0(), delta.amount1()) : (delta.amount1(), delta.amount0());
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 paid = inDelta < 0 ? uint256(uint128(-inDelta)) : 0;
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 out = outDelta > 0 ? uint256(uint128(outDelta)) : 0;
        if (j.quoting) revert QuoteResult(paid, out);
        if (j.buy) {
            if (paid != 0) poolManager.settle{value: paid}();
            if (out != 0) poolManager.take(key.currency1, j.recipient, out);
        } else {
            if (paid != 0) {
                poolManager.sync(key.currency1);
                IERC20(j.coin).safeTransfer(address(poolManager), paid);
                poolManager.settle();
            }
            if (out != 0) poolManager.take(key.currency0, j.recipient, out);
        }
        return abi.encode(paid, out);
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
