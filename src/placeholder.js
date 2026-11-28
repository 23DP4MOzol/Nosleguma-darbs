// Neutral "no photo" placeholder, served inline (no external placehold.co request,
// no English "No Image" text). Safe inside single- or double-quoted HTML attributes.
const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'>"
  + "<rect width='400' height='300' fill='#f0fdfa'/>"
  + "<g fill='none' stroke='#5eead4' stroke-width='10' stroke-linecap='round' stroke-linejoin='round'>"
  + "<rect x='140' y='100' width='120' height='96' rx='14'/><circle cx='200' cy='148' r='24'/>"
  + "<path d='M172 100l10-16h36l10 16'/></g></svg>";

export const NO_IMAGE = 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27');
