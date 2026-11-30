// 육각 지도 미리 굽기: npm run hexbake → src/data/hexmapBaked.ts (나라·도시를 바꾼 뒤 꼭 다시)
import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { bakeHexmap, buildHexmap } from '../src/data/hexmap';
it('hexmap bake', () => {
  const text = bakeHexmap(buildHexmap());
  writeFileSync('src/data/hexmapBaked.ts', `// 자동으로 만든 파일(npm run hexbake). 손으로 고치지 않음\nexport const HEX_BAKED = ${JSON.stringify(text)};\n`);
  console.log('baked', text.length);
});
