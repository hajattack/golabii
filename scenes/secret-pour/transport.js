import { solve } from './film.js';
self.onmessage = ({data}) => {
  const boundary = solve(data);
  self.postMessage(boundary,[boundary.sdf.buffer,boundary.link.buffer]);
};
