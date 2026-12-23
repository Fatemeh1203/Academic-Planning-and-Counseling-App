/** بازی صعود: هر دقیقهٔ درسِ انجام‌شده یک متر است. ارتفاع‌ها تقریبی و رایج‌اند. */
export const MILESTONES = [
  { name: 'برج آزادی', m: 45 }, { name: 'برج میلاد', m: 435 }, { name: 'برج خلیفه', m: 828 },
  { name: 'قلهٔ الوند', m: 3580 }, { name: 'قلهٔ سبلان', m: 4811 }, { name: 'قلهٔ دماوند', m: 5610 },
] as const

/** پس از دماوند، دور تازه از پای کوه شروع می‌شود. */
export function nextMilestone(meters: number) {
  const summit = MILESTONES.at(-1)!.m, lap = Math.floor(meters / summit), top = meters % summit
  return { lap, top, next: MILESTONES.find((x) => x.m > top)! }
}
