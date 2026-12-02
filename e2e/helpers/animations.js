// Waits for the page's CSS transitions to end. A dialog and its backdrop fade and slide in (Bootstrap, 0.3 s):
// axe must check the page once it stands still, or on a fast computer it measures half-transparent colours and
// reports color-contrast.
export const animationsDone = (page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
