/** 구분 값은 이름보다 작게 쓴다. draw-stage.module.css의 .slotNote 글자 크기와 같아야 한다. */
const NOTE_RATIO = 0.62;

/**
 * 글자 크기가 1일 때 문자열이 차지하는 너비의 어림값.
 * 한글·한자처럼 칸을 꽉 채우는 글자는 1, 영문·숫자·기호는 그보다 좁게 잡는다.
 * 실제보다 좁게 재면 글자가 칸을 넘치므로 넉넉한 쪽으로 어림한다.
 */
export function widthInEm(text: string): number {
  let width = 0;
  for (const char of text) {
    // U+1100(한글 자모)부터 뒤쪽은 대부분 전각 글자다
    width += (char.codePointAt(0) ?? 0) >= 0x1100 ? 1 : 0.62;
  }
  return width;
}

/** 너비가 em인 글이 room 안에 들어가도록 base에서 필요한 만큼만 줄인 글자 크기 */
export function fitFontSize(base: number, room: number, em: number): number {
  if (!(base > 0) || !(room > 0))
    throw new RangeError("글자 크기와 칸 너비는 0보다 커야 해요.");
  return em > 0 ? Math.min(base, room / em) : base;
}

/** 이름 옆에 구분 값을 작게 붙여 한 줄로 쓸 때의 글자 크기 */
export function labelFontSize(
  label: { name: string; note: string },
  base: number,
  room: number,
): number {
  const note = label.note
    ? NOTE_RATIO * (widthInEm(label.note) + widthInEm(" "))
    : 0;
  return fitFontSize(base, room, widthInEm(label.name) + note);
}
