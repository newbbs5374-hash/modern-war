# 등불 원정대 (LANTERN) — 1단계 손맛 시제품

2026-12-02 새로 만든 쿼터뷰 액션 로그라이트 RPG. 현대전 게임과 섞이지 않게 `/lantern/`에 따로 띄워요.
(새 저장소를 만들면 이 폴더·`lantern/index.html`·`public/lantern/`을 그대로 옮기면 돼요.)

- 주소: `/lantern/` (예: https://modern-war-pi.vercel.app/lantern/)
- 기획서: https://claude.ai/artifact/S3Efw5ATataEbNkDAP1Ej8

## 들어 있는 것(1단계)
- 영웅 2명(기사·마법사), 도적·야만전사는 잠김(2단계)
- 던전 5층, 적 5종(해골 병사·자객·전사·마법사·궁수) + 보스 해골 기사왕
- 이동·공격·회피·스킬 2개, 바닥 예고(빨강→노랑일 때 피하면 완벽 회피)
- 층마다 축복 카드 3장 중 1장(13종)
- 보상: 직접 100% + 보너스 최대 +50%(콤보·완벽 회피·안 맞고 층 깨기·보스 직접 처치), 자동 전투 70%(깬 층까지만), 보스 상자는 직접만
- 마을 강화 4종(체력·무기·층마다 회복·등불 기름), 저장은 기기 안(localStorage)

## 파일
| 파일 | 하는 일 |
|---|---|
| `data.ts` | 숫자 모음(영웅·적·층 구성·축복·강화·보상 규칙) |
| `logic.ts` | 규칙만(화면 없음): 전투·예고·투사체·웨이브·자동 전투·보상 |
| `logic.test.ts` | 자동 전투로 끝까지 돌려 균형·보상 규칙 확인 |
| `view.ts` | three.js 화면: 방 짓기, 캐릭터 동작, 예고·효과, 등불 빛, 빛 번짐 |
| `main.ts` · `lantern.css` | 캠프·HUD·축복·결과 화면, 휴대폰 이동 막대·버튼, 키보드 |
| `audio.ts` | 소리(파일 없이 Web Audio) |

## 3D 모형
`public/lantern/models/` — KayKit Adventurers·Skeletons·Dungeon Remastered (Kay Lousberg, CC0).
필요한 동작만 남기고 meshopt로 줄임(26MB → 9MB).
