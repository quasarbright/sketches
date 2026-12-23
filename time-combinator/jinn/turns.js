// What a number of turns looks like: its color and its digits. Everything that shows one uses these two, so robots,
// their lines and the timeline always agree. Both go round once every 100 turns (Mike); the game itself keeps counting.
export const hueOf = (turns) => (200 + turns * 3.6) % 360;
// always two characters wide, so nothing shifts between 9 and 10: the empty place is a space, not a zero
export const digitsOf = (turns) => String(Math.round(turns) % 100).padStart(2);
