# 최후 방어선 (LAST LINE) — 현대전 기지 방어 시험판

2026-12-01 새로 만든 혼자 하는 3D 기지 방어 게임. 기존 "현대전 사령관"과 섞이지 않게 따로 띄워요.

- 주소: `/defense/` (예: https://modern-war-pi.vercel.app/defense/)
- 입구: `defense/index.html` → `src/defense/main.ts` (vite.config.ts의 `build.rollupOptions.input`에 추가)
- 화면 틀: 기존 게임과 같은 `src/frame.ts`(412×891) 사용

## 파일

| 파일 | 하는 일 |
|---|---|
| `logic.ts` | 규칙만(화면 없음): 부대 6종, 적 11종, 공격 15번, 지도·길, 공습·미사일 |
| `logic.test.ts` | 한 판을 끝까지 자동으로 돌려 균형 확인(보통은 고르게 지으면 이김, 기관총만 지으면 짐) |
| `models.ts` | `public/battle3d/glb` 모형 불러오기·크기 맞춤·편 색 칠하기·나무 묶음 그리기 |
| `view.ts` | three.js 화면: 지형·길·숲·기지·부대·적·카메라(확대/옮기기)·사건 → 효과 |
| `fx.ts` | 불꽃·연기·예광탄·그을음·고리 효과(묶음으로 그려 가벼움) |
| `audio.ts` | 소리(파일 없이 Web Audio로 만듦) |
| `main.ts` · `defense.css` | 제목 화면, HUD, 짓기 카드, 강화·판매, 창 |

## 균형 숫자 바꾸기

`logic.ts`의 `TOWERS`(비용·화력·사거리), `ENEMIES`(체력·속도·장갑·보상), `WAVES`(공격 구성), `DIFFS`(난이도)만 고치면 돼요.
고친 뒤 `npx vitest run src/defense`로 균형 시험.

## 3D 모형 출처

모두 저장소에 이미 있던 모형(`public/battle3d/glb`, 출처는 `public/battle3d/README.md`·`CREDITS-1129.txt`). 게임 안 "만든 사람" 창에 이름을 표시해요(CC BY 4.0 조건).
