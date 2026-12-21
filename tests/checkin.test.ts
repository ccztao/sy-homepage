import test from "node:test";
import assert from "node:assert/strict";
import { isCheckinDone } from "../src/home/checkin";
import { parseModuleSize } from "../src/home/modules";

test("check-in completes only when count reaches target", () => {
    assert.equal(isCheckinDone(0, 3), false);
    assert.equal(isCheckinDone(1, 3), false);
    assert.equal(isCheckinDone(2, 3), false);
    assert.equal(isCheckinDone(3, 3), true);
    assert.equal(isCheckinDone(4, 3), true);
    assert.equal(isCheckinDone(1, 1), true);
    assert.equal(isCheckinDone(0, 0), false);
    assert.equal(isCheckinDone(undefined, undefined), false);
});

test("custom module sizes parse the 3x variants", () => {
    assert.equal(parseModuleSize("1x3"), "1x3");
    assert.equal(parseModuleSize("3x1"), "3x1");
    assert.equal(parseModuleSize("2x3"), "2x3");
    assert.equal(parseModuleSize("3x2"), "3x2");
    assert.equal(parseModuleSize("4x4"), "1x1");
});
