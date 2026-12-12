// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {RoomKeys} from "../src/RoomKeys.sol";
import {SplitterFactory} from "../src/RoomFeeSplitter.sol";
import {RoomSwap} from "../src/RoomSwap.sol";

/// Trades a live Montra coin through RoomSwap on a fork of Elysium. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract RoomSwapFork -vv
contract RoomSwapForkTest is Test {
    /// A Montra coin with a live HYPE pool.
    address constant COIN = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;
    IPoolManager constant PM = IPoolManager(0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1);
    IHooks constant HOOK = IHooks(0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC);

    RoomSwap swap;
    SplitterFactory splitters;
    address host = makeAddr("host");
    address trader = makeAddr("trader");

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
        RoomKeys keys = new RoomKeys(address(this), address(this), 1);
        splitters = new SplitterFactory(keys, address(0), address(this), address(this));
        swap = new RoomSwap(address(this), PM, HOOK, 8388608, 200, splitters, 100);
        vm.deal(trader, 10 ether);
    }

    function test_buyThenSell() public {
        address pot = splitters.predict(host);
        uint256 quoted = swap.quote(COIN, true, 1 ether);
        assertGt(quoted, 0);

        vm.prank(trader);
        uint256 got = swap.buy{value: 1 ether}(COIN, host, (quoted * 99) / 100, block.timestamp + 60);
        emit log_named_decimal_uint("coin for 1 HYPE", got, 18);
        assertEq(got, quoted, "quote matches the fill");
        assertEq(IERC20(COIN).balanceOf(trader), got);
        assertEq(pot.balance, 0.01 ether, "1% fee to the host's splitter");
        assertEq(trader.balance, 9 ether);

        uint256 sellQuote = swap.quote(COIN, false, got);
        uint256 before = trader.balance;
        vm.startPrank(trader);
        IERC20(COIN).approve(address(swap), got);
        uint256 hype = swap.sell(COIN, host, got, (sellQuote * 99) / 100, block.timestamp + 60);
        vm.stopPrank();
        emit log_named_decimal_uint("HYPE back after the round trip", hype, 18);
        assertEq(hype, sellQuote, "sell quote matches the fill");
        assertEq(trader.balance - before, hype);
        assertEq(IERC20(COIN).balanceOf(trader), 0);
        assertGt(pot.balance, 0.01 ether, "sell fee also to the splitter");
        assertEq(address(swap).balance, 0, "nothing left in the router");
        assertEq(IERC20(COIN).balanceOf(address(swap)), 0);
    }

    function test_minOutAndDeadline() public {
        uint256 quoted = swap.quote(COIN, true, 1 ether);
        vm.prank(trader);
        vm.expectRevert(abi.encodeWithSelector(RoomSwap.TooLittleOut.selector, quoted, quoted + 1));
        swap.buy{value: 1 ether}(COIN, host, quoted + 1, block.timestamp + 60);

        vm.prank(trader);
        vm.expectRevert(RoomSwap.Expired.selector);
        swap.buy{value: 1 ether}(COIN, host, 0, block.timestamp - 1);

        vm.prank(trader);
        vm.expectRevert(RoomSwap.NoHost.selector);
        swap.buy{value: 1 ether}(COIN, address(0), 0, block.timestamp + 60);
    }

    function test_feeCappedAndOwnerOnly() public {
        vm.expectRevert(RoomSwap.FeeTooHigh.selector);
        swap.setFee(201);
        vm.prank(trader);
        vm.expectRevert();
        swap.setFee(50);
        swap.setFee(0);
        vm.prank(trader);
        swap.buy{value: 1 ether}(COIN, host, 0, block.timestamp + 60);
        assertEq(splitters.predict(host).balance, 0);
    }

    function test_strangersCannotSendHype() public {
        vm.prank(trader);
        (bool ok,) = address(swap).call{value: 1}("");
        assertFalse(ok);
    }
}
