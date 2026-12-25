// What a number of turns looks like: its color and its digits. Everything that shows one uses these two, so robots,
// their lines and the timeline always agree. The color goes round once in 100 turns (Mike), and you explode at 100.
export const hueOf = (turns) => (200 + turns * 3.6) % 360;
// at least two characters wide, so nothing shifts between 9 and 10: the empty place is a space, not a zero. A third only
// ever shows on the turn you explode
export const digitsOf = (turns) => String(Math.round(turns)).padStart(2);
