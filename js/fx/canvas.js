import { $ } from '../utils.js';
import { state } from '../state.js';

export const cv = $('#bg');
export const X = cv.getContext('2d');

export function initCanvas() {
  const rs = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    state.W = innerWidth;
    state.H = innerHeight;
    cv.width = state.W * d;
    cv.height = state.H * d;
    X.setTransform(d, 0, 0, d, 0, 0);
  };
  addEventListener('resize', rs);
  rs();
}
