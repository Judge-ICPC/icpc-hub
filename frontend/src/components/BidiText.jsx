import { splitBidiRuns } from '../lib/bidiText.js';

/**
 * نص فيه عربي ولاتيني جنب بعض (بيان مسألة، بوست، رسالة شرح) بيتعرض من غير
 * ما الأقواس والرموز اللاتينية تتقلب.
 *
 * السطر العربي بيتقرا من اليمين للشمال، فـ «[1, 2, 5]» جواه بيطلع «5, 2, 1]».
 * هنا بنعزل كل قطعة لاتينية/فيها أقواس في <bdi> فيفضل ترتيبها الداخلي صح
 * (شوف lib/bidiText.js). الاتجاه واللغة بيتحددوا على العنصر الأب.
 */
export default function BidiText({ text }) {
  return splitBidiRuns(text).map((run, index) =>
    run.bidi ? <bdi key={index}>{run.text}</bdi> : run.text,
  );
}
