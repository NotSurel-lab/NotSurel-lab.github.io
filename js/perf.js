// Что телефон тянет. gfx: слабое железо или «меньше движения» → без тяжёлой 3D-графики.
// net: экономия трафика или медленная сеть → ролики только по нажатию. Без DOM: проверка в tools/check-perf.mjs
export function perfFlags({ query, reduced, saveData, effectiveType, deviceMemory, fps }) {
  if (query === 'lite' || query === 'full') { const l = query === 'lite'; return { gfx: l, net: l }; } // ?perf=lite / ?perf=full
  const gfx = Boolean(reduced || deviceMemory <= 2 || fps < 35);
  return { gfx, net: gfx || Boolean(saveData || /2g|3g/.test(effectiveType || '')) };
}
