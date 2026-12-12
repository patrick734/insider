// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {RoomKeys} from "../src/RoomKeys.sol";
import {RoomAccess} from "../src/RoomAccess.sol";
import {SplitterFactory} from "../src/RoomFeeSplitter.sol";
import {RoomSwap} from "../src/RoomSwap.sol";

/// Deploys RoomKeys, RoomAccess, SplitterFactory and RoomSwap on Elysium (chain 99901).
///   OWNER         admin (use a Safe); required
///   TREASURY      receives the protocol fee and the treasury share of swap fees; required
///   POOL_MANAGER  Uniswap v4 PoolManager that Montra pools live in (default: Elysium's)
///   MONTRA_HOOK   the hook every Montra pool uses (default: Elysium's)
///   POOL_FEE      Montra pools' fee field (default 0x800000, the dynamic-fee flag)
///   TICK_SPACING  Montra pools' tick spacing (default 200)
///   SWAP_FEE_BPS  in-app swap fee to the host's splitter (default 100 = 1%, at most 200)
///   KEY_PRICE_SCALE  multiplies the key curve (base: first key 0.002); default 100, so the first key costs 0.2 HYPE
///   WRAPPED       wrapped HYPE, only used to unwrap stray deposits in splitters (default none)
contract Deploy is Script {
    function run() external {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) revert("Not Elysium mainnet (chain 99901)");
        address owner = vm.envAddress("OWNER");
        address treasury = vm.envAddress("TREASURY");
        IPoolManager pm = IPoolManager(vm.envOr("POOL_MANAGER", address(0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1)));
        IHooks hook = IHooks(vm.envOr("MONTRA_HOOK", address(0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC)));
        uint24 poolFee = uint24(vm.envOr("POOL_FEE", uint256(8388608)));
        int24 tickSpacing = int24(vm.envOr("TICK_SPACING", int256(200)));
        uint16 swapFeeBps = uint16(vm.envOr("SWAP_FEE_BPS", uint256(100)));
        address wrapped = vm.envOr("WRAPPED", address(0));
        uint256 priceScale = vm.envOr("KEY_PRICE_SCALE", uint256(100));

        vm.startBroadcast();
        RoomKeys keys = new RoomKeys(owner, treasury, priceScale);
        RoomAccess access = new RoomAccess(keys);
        SplitterFactory splitters = new SplitterFactory(keys, wrapped, treasury, owner);
        RoomSwap swap = new RoomSwap(owner, pm, hook, poolFee, tickSpacing, splitters, swapFeeBps);
        vm.stopBroadcast();

        console.log("NEXT_PUBLIC_KEYS_ADDRESS=%s", address(keys));
        console.log("NEXT_PUBLIC_ROOM_ACCESS_ADDRESS=%s", address(access));
        console.log("NEXT_PUBLIC_SPLITTER_FACTORY_ADDRESS=%s", address(splitters));
        console.log("NEXT_PUBLIC_ROOM_SWAP_ADDRESS=%s", address(swap));
        console.log("NEXT_PUBLIC_KEY_PRICE_SCALE=%s", priceScale);
        console.log("START_BLOCK=%s", block.number);
    }
}
