/** Whether the panel stands beside the picture: on anything wide, and on a phone on its side. As in style.css. */
export const wide = () =>
  matchMedia('(min-width: 760px), (min-width: 560px) and (max-height: 500px)').matches;
