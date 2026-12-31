// The color schemes a campaign can have. Their colors are in style.css, under [data-look].
export const LOOKS = [['blueprint', 'Blueprint'], ['forest', 'Forest'], ['ember', 'Ember'], ['gold', 'Gold'], ['violet', 'Violet'], ['rose', 'Rose'], ['slate', 'Slate']];
export const lookOf = c => LOOKS.some(([k]) => k === c?.look) ? c.look : 'blueprint'; // one from a newer version is shown as the first
