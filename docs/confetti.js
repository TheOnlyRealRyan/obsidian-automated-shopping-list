// Confetti: bits in the colours of the recipe types fly up from one point and fall. `box` is an element with the class "burst"
export function confetti(box, colours, { bits = 34, reach = 1 } = {}) {
  const wide = box.clientWidth * reach;
  for (let n = 0; n < bits; n++) {
    const bit = document.createElement('i'), way = (Math.random() - 0.5) * Math.PI * 1.25, far = wide * (0.18 + Math.random() * 0.34);
    const x = Math.sin(way) * far, y = -Math.cos(way) * far * 0.45;
    bit.style.background = `var(--${colours[n % colours.length]})`; if (n % 3) bit.style.borderRadius = '2px';
    box.append(bit);
    bit.animate([
      { transform: 'translate(0, 0) scale(.4)', opacity: 1 },
      { transform: `translate(${x * 0.8}px, ${y}px) rotate(${way * 200}deg)`, opacity: 1, offset: 0.35, easing: 'ease-in' },
      { transform: `translate(${x}px, ${wide * (0.3 + Math.random() * 0.4)}px) rotate(${way * 600}deg)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.1, .8, .3, 1)' }).onfinish = () => bit.remove();
  }
}
