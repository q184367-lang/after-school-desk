const allowedEmoji = new Set(['📝','📖','📚','✏','✏️','🌱']);
/** Apply only to a newly generated draft or a teacher-requested reformat. */
export function formatParentText(text: string, emoji = false) {
  let count = 0;
  const parts = new Intl.Segmenter('zh', {granularity:'grapheme'}).segment(text);
  let result = '';
  for (const {segment} of parts) {
    const isEmoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment);
    if (!isEmoji) { result += segment; continue; }
    if (emoji && count < 2 && allowedEmoji.has(segment)) { result += segment; count++; }
  }
  return result.replace(/[ \t]+\n/g,'\n').replace(/^[ \t]+/gm,'').replace(/[ \t]{2,}/g,' ').replace(/\n{3,}/g,'\n\n').trim();
}
