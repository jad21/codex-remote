// Distingue un swipe horizontal intencional del scroll vertical y del toque simple.
function shouldDismissToastGesture(startX, startY, endX, endY, threshold = 48) {
  const horizontal = endX - startX;
  const vertical = endY - startY;
  return Math.abs(horizontal) >= threshold && Math.abs(horizontal) > Math.abs(vertical) * 1.25;
}

const agentDismiss = { shouldDismissToastGesture };
if (typeof module !== 'undefined') module.exports = agentDismiss;
