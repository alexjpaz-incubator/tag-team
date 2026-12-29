// Print happens in three steps, each with its own address so Back works. No DOM here, so it can be tested.
export const STEPS = [['', 'What'], ['layout', 'Layout'], ['go', 'Print']];

// Which step an address names: 0, 1 or 2. Anything else (a set's id, say) is the first step.
export function stepOf(hash) {
  const [, page, part = ''] = hash.split('/');
  if (page !== 'print') return 0;
  return Math.max(0, STEPS.findIndex(([key]) => key === part));
}

export const stepHash = (i) => `#/print${STEPS[i][0] ? `/${STEPS[i][0]}` : ''}`;

// What a finger's move across the screen means: 1 for the next step (a swipe to the left), -1 for the one
// before, 0 for anything short, slow to commit or mostly up and down, so scrolling the page never turns it.
export function swipe(dx, dy) {
  if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 2) return 0;
  return dx < 0 ? 1 : -1;
}
