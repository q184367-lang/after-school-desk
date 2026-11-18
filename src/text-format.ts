/** Apply only when creating a draft or when the teacher requests formatting. */
export function formatParentText(text: string, emoji = false) {
  const segments = new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(text);
  let result = "";
  for (const { segment } of segments) {
    if (!/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)) result += segment;
  }
  result = result.replace(/[ \t]+\n/g, "\n").replace(/^[ \t]+/gm, "")
    .replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const followUp = /未完成|没(?:有)?完成|基本完成|部分完成|待订正|需(?:要)?订正|尚未|还没|未核实|请|需要|仍需|错漏|漏写|漏读|未带|家长配合|留在学校|在学校已上交/;
  return result && emoji && !followUp.test(result) ? result + " 📝" : result;
}
