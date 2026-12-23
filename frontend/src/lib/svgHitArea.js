/**
 * نصف قطر منطقة اللمس لنقطة تفاعلية جوه SVG بيتحجّم مع الـ viewBox.
 *
 * المشكلة: دايرة بلون شفاف بنصف قطر ثابت بوحدات الـ viewBox (مثلًا 14)
 * قطرها بالـ CSS px بيصغر لما الـ SVG بيصغر على الموبايل — عند عرض
 * 390px كانت النقطة ~18-20px، تحت حد WCAG 2.2 ‏(2.5.8) الأدنى 24px.
 * الحل: نقيس عرض الـ SVG المرسوم فعليًا بالـ CSS px، ونحسب نصف القطر
 * بوحدات الـ viewBox اللي دايمًا بيرسم قطر ≥24 CSS px:
 *   hitR_units = (minDiameterCssPx / 2) * (viewBoxWidth / renderedCssWidth)
 * وبنحتفظ بحد أدنى تصميمي (14 وحدة) للشاشات الكبيرة.
 */
export function svgHitRadius(renderedCssWidth, viewBoxWidth = 430, { minDiameterCssPx = 24, designRadius = 14 } = {}) {
  const cssW = Number(renderedCssWidth) || 0;
  const vbW = Number(viewBoxWidth) || 430;
  if (!(cssW > 0)) return designRadius;
  // هامش 2% ضد أخطاء الفلوتينج: القطر المرسوم يفضل ≥ الحد بالظبط.
  const needed = ((Number(minDiameterCssPx) || 24) / 2) * (vbW / cssW) * 1.02;
  return Math.max(designRadius, needed);
}
