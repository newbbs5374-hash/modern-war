/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 12-01 "최후 방어선" /defense/, 12-02 "등불 원정대" /lantern/, 12-03 문명식 "천년 전선" /civ/ 따로(기존 게임과 안 섞이게)
  build: { rollupOptions: { input: { main: 'index.html', defense: 'defense/index.html', lantern: 'lantern/index.html', civ: 'civ/index.html', civUnits: 'civ/units.html' } } },
  // 평소 시험은 src만. 균형 시뮬(sim/)은 `npm run sim`으로 따로
  test: { include: ['src/**/*.test.ts'], testTimeout: 60000 }, // 11-27 나라 36개: 긴 모의가 느려져 기본 30초 → 11-28 전체 실행 때 무거운 시험이 겹치면 30초를 넘어 60초
});
