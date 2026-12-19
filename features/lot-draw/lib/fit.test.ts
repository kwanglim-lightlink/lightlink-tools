import { describe, expect, it } from "vitest";
import { fitFontSize, labelFontSize, widthInEm } from "./fit";

describe("widthInEm", () => {
  it("한글은 한 글자를 1로, 영문과 숫자는 그보다 좁게 잰다", () => {
    expect(widthInEm("김하늘")).toBe(3);
    expect(widthInEm("abc")).toBeCloseTo(1.86);
    expect(widthInEm("김A1")).toBeCloseTo(2.24);
    expect(widthInEm("")).toBe(0);
  });
});

describe("fitFontSize", () => {
  it("칸에 들어가면 기본 크기를 그대로 쓴다", () => {
    expect(fitFontSize(3.1, 18, 3)).toBe(3.1);
  });

  it("넘치면 칸 너비에 딱 맞게 줄인다", () => {
    const size = fitFontSize(3.1, 18, 12);

    expect(size).toBe(1.5);
    expect(size * 12).toBeLessThanOrEqual(18);
  });

  it("빈 글에는 기본 크기를 쓴다", () => {
    expect(fitFontSize(2.1, 18, 0)).toBe(2.1);
  });

  it("칸 너비나 기본 크기가 0 이하면 오류를 낸다", () => {
    expect(() => fitFontSize(0, 18, 3)).toThrow(RangeError);
    expect(() => fitFontSize(2.1, 0, 3)).toThrow(RangeError);
    expect(() => fitFontSize(2.1, Number.NaN, 3)).toThrow(RangeError);
  });
});

describe("labelFontSize", () => {
  it("가장 긴 이름(12자)도 칸 안에 들어가는 크기를 준다", () => {
    const name = "가나다라마바사아자차카타";
    const size = labelFontSize({ name, note: "" }, 3.1, 18);

    expect(size).toBeLessThan(3.1);
    expect(size * widthInEm(name)).toBeLessThanOrEqual(18);
  });

  it("구분 값이 붙으면 그만큼 더 줄인다", () => {
    const plain = labelFontSize(
      { name: "가나다라마바사아", note: "" },
      3.1,
      18,
    );
    const noted = labelFontSize(
      { name: "가나다라마바사아", note: "청년부1234" },
      3.1,
      18,
    );

    expect(noted).toBeLessThan(plain);
  });

  it("짧은 이름은 줄이지 않는다", () => {
    expect(labelFontSize({ name: "김하늘", note: "1234" }, 2.1, 18)).toBe(2.1);
  });
});
