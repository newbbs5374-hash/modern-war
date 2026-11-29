// 11-29 대장: 순방에 이벤트를 훨씬 많이.
// 1) 현안(풀어야 끝나는 것)을 10 → 40가지로.
// 2) 돌발 이벤트 30가지: 순방마다 2개가 도시에 같이 나옴(안 풀어도 순방은 끝남). 고르는 길마다 보상이 다름(💎 루비·🎫 가속권·자원·예산·민심·지지도·문화).
import type { Res } from './economy';

export interface IssueDef { id: string; icon: string; title: string; text: string; pay: string; talk: string }
export const MORE_ISSUES: IssueDef[] = [
  { id: 'bus', icon: '🚌', title: '시골 버스', text: '하루 두 번 오던 버스마저 끊긴다고 해요.', pay: '버스 노선을 지켜 줘요', talk: '버스를 타고 마을까지 같이 가요' },
  { id: 'flood', icon: '🌊', title: '물난리', text: '지난여름 물난리로 집을 잃은 주민들이 아직 천막에 살아요.', pay: '임시 주택을 지어 줘요', talk: '천막을 돌며 손을 잡아 드려요' },
  { id: 'fire', icon: '🔥', title: '산불 자리', text: '산불이 난 산이 아직 시커멓고 주민들이 다시 불날까 걱정해요.', pay: '나무 심기 예산을 내려요', talk: '소방관과 함께 산을 돌아요' },
  { id: 'rent', icon: '🏚️', title: '전셋값', text: '전셋값이 너무 올라 신혼부부들이 도시를 떠나요.', pay: '공공 임대를 늘려요', talk: '신혼부부 집에 찾아가 이야기를 들어요' },
  { id: 'subway', icon: '🚇', title: '지하철 연장', text: '지하철을 우리 동네까지 이어 달라는 서명이 10만 명이에요.', pay: '연장 공사비를 대요', talk: '서명 대표들과 만나요' },
  { id: 'dust', icon: '😷', title: '미세먼지', text: '공장 굴뚝 연기 때문에 아이들이 기침을 해요.', pay: '먼지 거르는 장치를 달아 줘요', talk: '어린이집 아이들과 산책해요' },
  { id: 'water', icon: '🚰', title: '수돗물', text: '수돗물에서 냄새가 난다는 민원이 쏟아져요.', pay: '정수장을 새로 고쳐요', talk: '정수장에 가서 물을 직접 마셔 봐요' },
  { id: 'trash', icon: '🗑️', title: '쓰레기장', text: '새 쓰레기장을 어디에 둘지 마을끼리 다퉈요.', pay: '최신 소각장과 주민 혜택을 줘요', talk: '두 마을 이장을 한자리에 앉혀요' },
  { id: 'night', icon: '🌃', title: '밤길', text: '골목이 어두워 밤에 다니기 무섭다고 해요.', pay: '가로등과 CCTV를 달아요', talk: '밤에 골목을 같이 걸어요' },
  { id: 'pet', icon: '🐕', title: '떠돌이 개', text: '버려진 개들이 무리를 지어 다녀 주민이 불안해요.', pay: '보호소를 지어 줘요', talk: '봉사자들과 산책을 시켜요' },
  { id: 'fish', icon: '🐟', title: '어획량', text: '바다 고기가 줄어 어민들이 배를 묶어 두고 있어요.', pay: '어민 지원금을 줘요', talk: '새벽 배를 같이 타요' },
  { id: 'tourist', icon: '🧳', title: '관광객', text: '관광객이 줄어 숙박집이 문을 닫고 있어요.', pay: '관광 홍보 예산을 내려요', talk: '숙박집 사장님들과 차를 마셔요' },
  { id: 'disabled', icon: '♿', title: '장애인 이동', text: '휠체어로 다닐 수 없는 길이 너무 많아요.', pay: '경사로와 저상버스를 늘려요', talk: '휠체어를 타고 길을 직접 다녀 봐요' },
  { id: 'nurse', icon: '👩‍⚕️', title: '돌봄 인력', text: '요양원 일손이 모자라 어르신 돌봄이 힘들어요.', pay: '돌봄 인력 월급을 올려요', talk: '요양원에서 하루 일을 거들어요' },
  { id: 'museum', icon: '🏺', title: '향토 박물관', text: '마을 유물이 창고에서 썩어 가요.', pay: '향토 박물관을 지어 줘요', talk: '유물을 하나하나 같이 살펴봐요' },
  { id: 'library', icon: '📚', title: '작은 도서관', text: '동네 도서관이 예산이 없어 문을 닫는대요.', pay: '도서관 운영비를 대 줘요', talk: '아이들에게 책을 읽어 줘요' },
  { id: 'sports', icon: '⚽', title: '동네 구장', text: '조기 축구회가 쓸 운동장이 없다고 해요.', pay: '인조 잔디 구장을 지어요', talk: '조기 축구에 같이 뛰어요' },
  { id: 'smallbiz', icon: '🏪', title: '골목 가게', text: '큰 마트가 들어와 골목 가게가 줄줄이 문을 닫아요.', pay: '골목 상권 지원금을 줘요', talk: '골목 가게에서 장을 봐요' },
  { id: 'startup', icon: '💡', title: '창업 공간', text: '청년 창업가들이 일할 공간이 없대요.', pay: '창업 지원 센터를 열어요', talk: '청년 대표들과 피자를 먹어요' },
  { id: 'veteran', icon: '🎖️', title: '참전 용사', text: '나이 든 참전 용사들이 잊혀 간다며 서운해해요.', pay: '보훈 수당을 올려요', talk: '용사들에게 경례를 올려요' },
  { id: 'multi', icon: '🌏', title: '이주 가정', text: '이주민 가정 아이들이 학교에서 어울리지 못해요.', pay: '한국어 교실을 열어 줘요', talk: '이주 가정 잔치에 함께해요' },
  { id: 'power', icon: '⚡', title: '송전탑', text: '마을 한가운데 송전탑이 선다고 주민이 반대해요.', pay: '땅속 전선으로 바꿔요', talk: '주민들과 밤새 이야기해요' },
  { id: 'heat', icon: '🥵', title: '폭염', text: '여름 폭염에 쪽방촌 어르신들이 쓰러졌어요.', pay: '무더위 쉼터를 늘려요', talk: '얼음물을 들고 쪽방촌을 돌아요' },
  { id: 'snow', icon: '❄️', title: '폭설', text: '폭설로 산골 마을 길이 일주일째 막혔어요.', pay: '제설 장비를 사 줘요', talk: '눈을 같이 치워요' },
  { id: 'crime', icon: '🚓', title: '파출소', text: '파출소가 없어져 범죄가 늘었다고 해요.', pay: '파출소를 다시 열어요', talk: '경찰과 함께 순찰을 돌아요' },
  { id: 'kids', icon: '👶', title: '산부인과', text: '아이를 낳을 병원이 없어 1시간 넘게 달려가야 해요.', pay: '공공 산부인과를 지어요', talk: '임신부들을 만나 이야기를 들어요' },
  { id: 'culture2', icon: '🎭', title: '지역 극단', text: '50년 된 지역 극단이 문 닫을 위기래요.', pay: '극단에 지원금을 줘요', talk: '공연을 보고 기립 박수를 쳐요' },
  { id: 'road', icon: '🛣️', title: '구멍 난 길', text: '도로 곳곳에 구멍이 나서 차가 망가진대요.', pay: '도로를 다시 깔아요', talk: '구멍마다 표시하고 점검을 약속해요' },
  { id: 'temple', icon: '🛕', title: '오래된 절', text: '천 년 된 절의 지붕이 무너질 지경이에요.', pay: '문화재 보수비를 내려요', talk: '스님과 차를 마시며 이야기를 들어요' },
  { id: 'scam', icon: '📞', title: '보이스 피싱', text: '어르신들이 전화 사기로 평생 모은 돈을 잃었어요.', pay: '피해 지원과 예방 교육을 해요', talk: '경로당에서 사기 막는 법을 알려 드려요' },
];

export interface Reward {
  ruby?: number;
  boosts?: number;
  res?: Partial<Record<Res, number>>;
  /** 하루 예산의 몫(+면 들어옴, −면 나감) */
  budget?: number;
  loyalty?: number;
  approval?: number;
  culture?: number;
}
export interface EvOpt {
  label: string;
  give: Reward;
  /** 있으면 성공 확률(0~1). 실패하면 fail 보상 */
  chance?: number;
  fail?: Reward;
}
export interface SurpriseDef { id: string; icon: string; title: string; text: string; opts: EvOpt[] }

export const SURPRISES: SurpriseDef[] = [
  { id: 'kid', icon: '🧒', title: '꼬마의 편지', text: '한 아이가 삐뚤빼뚤 쓴 편지를 건네요. "우리 동네에 놀이터를 만들어 주세요!"', opts: [
    { label: '편지를 읽고 놀이터를 약속해요', give: { budget: -0.02, loyalty: 4, approval: 1 } },
    { label: '아이와 사진을 찍어 SNS에 올려요', give: { approval: 2, ruby: 3 } },
  ] },
  { id: 'farmer', icon: '🧑‍🌾', title: '농부의 선물', text: '할아버지 농부가 올해 첫 수확을 바구니에 담아 왔어요.', opts: [
    { label: '고맙게 받고 같이 먹어요', give: { loyalty: 3, res: { 차잎: 3 } } },
    { label: '농산물 직거래 장터를 열어 줘요', give: { budget: -0.015, loyalty: 5, approval: 1 } },
  ] },
  { id: 'scientist', icon: '🧑‍🔬', title: '시골 발명가', text: '창고에서 혼자 발명을 하던 아저씨가 신기한 기계를 보여 줘요.', opts: [
    { label: '나라 연구소와 이어 줘요', give: { boosts: 2, res: { 정밀부품: 2 } } },
    { label: '특허 비용을 대 줘요', give: { budget: -0.02, ruby: 6 } },
  ] },
  { id: 'mine', icon: '⛏️', title: '옛 광산', text: '문 닫은 광산에 아직 광석이 남아 있다는 이야기를 들었어요.', opts: [
    { label: '조사단을 보내요(반반)', chance: 0.55, give: { res: { 텅스텐: 4, 강철: 4 } }, fail: { budget: -0.01 } },
    { label: '관광 동굴로 꾸며요', give: { culture: 40, loyalty: 2 } },
  ] },
  { id: 'reporter', icon: '🎤', title: '기자 질문', text: '지역 기자가 갑자기 마이크를 들이대며 날카로운 질문을 해요.', opts: [
    { label: '솔직하게 답해요(성공 70%)', chance: 0.7, give: { approval: 3 }, fail: { approval: -1 } },
    { label: '웃으며 다음에 답하겠다고 해요', give: {} },
  ] },
  { id: 'busker', icon: '🎸', title: '거리 공연', text: '광장에서 청년 밴드가 공연 중이에요. 함께 노래하자고 손짓해요.', opts: [
    { label: '마이크를 잡고 한 곡 불러요', give: { approval: 2, culture: 30, ruby: 2 } },
    { label: '박수만 치고 지나가요', give: { loyalty: 1 } },
  ] },
  { id: 'chef', icon: '🍲', title: '맛집 사장님', text: '40년 된 국밥집 사장님이 한 그릇 대접하겠다고 해요.', opts: [
    { label: '같이 앉아 먹어요', give: { loyalty: 3, approval: 1 } },
    { label: '이 집을 나라 맛집으로 알려요', give: { culture: 50, ruby: 3 } },
  ] },
  { id: 'student', icon: '🎓', title: '수재 학생', text: '전국 1등을 한 시골 학생이 학비가 없어 대학을 포기한대요.', opts: [
    { label: '나라 장학금을 줘요', give: { budget: -0.01, boosts: 1, loyalty: 3 } },
    { label: '격려 편지만 써 줘요', give: { loyalty: 1 } },
  ] },
  { id: 'veteran2', icon: '🎖️', title: '노병의 훈장', text: '90살 노병이 70년 전 받은 훈장을 보여 주며 눈물을 글썽여요.', opts: [
    { label: '경례하고 새 훈장을 달아 드려요', give: { approval: 2, loyalty: 3 } },
    { label: '그 이야기를 영화로 만들게 해요', give: { culture: 60, ruby: 4 } },
  ] },
  { id: 'oil', icon: '🛢️', title: '땅속 기름', text: '논에서 시커먼 기름이 솟는다는 신고가 들어왔어요!', opts: [
    { label: '시추해 봐요(성공 40%)', chance: 0.4, give: { res: { 석유: 8, 천연가스: 4 } }, fail: { budget: -0.015 } },
    { label: '농민 피해부터 보상해요', give: { budget: -0.01, loyalty: 4 } },
  ] },
  { id: 'fest', icon: '🏮', title: '마을 축제', text: '마침 마을 축제 날이에요. 주민들이 축제를 열어 달래요.', opts: [
    { label: '축제를 열어요', give: { budget: -0.015, culture: 80, loyalty: 3 } },
    { label: '줄다리기에만 끼어요', give: { loyalty: 2, ruby: 2 } },
  ] },
  { id: 'cyber', icon: '💻', title: '해커 소년', text: '동네 PC방 소년이 나라 사이트의 구멍을 찾았다며 찾아왔어요.', opts: [
    { label: '사이버 부대에 데려가요', give: { boosts: 2, ruby: 3 } },
    { label: '조용히 고치고 상을 줘요', give: { budget: -0.005, approval: 1, boosts: 1 } },
  ] },
  { id: 'storm', icon: '🌪️', title: '갑작스런 태풍', text: '순방 중에 태풍이 몰려와요!', opts: [
    { label: '현장에 남아 대피를 지휘해요', give: { loyalty: 5, approval: 2 } },
    { label: '안전한 곳에서 회의해요', give: { loyalty: -1 } },
  ] },
  { id: 'auction', icon: '🖼️', title: '골동품 경매', text: '시골 장터에서 오래된 그림이 헐값에 나왔어요. 진품일지도요!', opts: [
    { label: '사 봐요(진품 50%)', chance: 0.5, give: { culture: 120, ruby: 6 }, fail: { budget: -0.005 } },
    { label: '박물관에 감정을 맡겨요', give: { culture: 30 } },
  ] },
  { id: 'company', icon: '🏢', title: '공장장의 부탁', text: '중견 공장 사장이 공장을 넓히고 싶다며 땅을 부탁해요.', opts: [
    { label: '산업 단지를 내줘요', give: { budget: 0.03, res: { 강철: 3 } } },
    { label: '환경 기준을 지키게 해요', give: { loyalty: 2, budget: 0.01 } },
  ] },
  { id: 'grandma', icon: '👵', title: '할머니의 김치', text: '할머니가 손수 담근 김치를 한 통 안겨 줘요.', opts: [
    { label: '감사히 받아요', give: { loyalty: 3 } },
    { label: '김치를 장병들에게 보내요', give: { loyalty: 2, boosts: 1, approval: 1 } },
  ] },
  { id: 'drone', icon: '🛸', title: '수상한 드론', text: '하늘에 정체를 알 수 없는 드론이 떠 있어요!', opts: [
    { label: '경호팀이 잡아요', give: { res: { 반도체: 2, 정밀부품: 2 }, boosts: 1 } },
    { label: '모른 척 지나가요', give: {} },
  ] },
  { id: 'youtuber', icon: '📹', title: '인기 유튜버', text: '구독자 300만 유튜버가 같이 영상을 찍자고 해요.', opts: [
    { label: '같이 찍어요(대박 60%)', chance: 0.6, give: { approval: 4, ruby: 5 }, fail: { approval: -1 } },
    { label: '정중하게 거절해요', give: {} },
  ] },
  { id: 'monk', icon: '🧘', title: '산사 스님', text: '산속 스님이 나라의 앞날을 위한 덕담을 건네요.', opts: [
    { label: '절에서 하룻밤 묵어요', give: { approval: 1, culture: 40, boosts: 1 } },
    { label: '시주하고 떠나요', give: { budget: -0.005, ruby: 3 } },
  ] },
  { id: 'gold', icon: '🪙', title: '강가의 금', text: '아이들이 강가에서 반짝이는 모래를 주웠어요. 금일지도 몰라요!', opts: [
    { label: '조사해 봐요(성공 35%)', chance: 0.35, give: { res: { 금: 5 }, ruby: 4 }, fail: { loyalty: 1 } },
    { label: '아이들에게 선물로 줘요', give: { loyalty: 2 } },
  ] },
  { id: 'twin', icon: '🤝', title: '자매 도시', text: '외국 도시 시장이 마침 와 있어요. 자매 도시를 맺자고 해요.', opts: [
    { label: '자매 도시를 맺어요', give: { culture: 50, budget: 0.01, approval: 1 } },
    { label: '다음에 보자고 해요', give: {} },
  ] },
  { id: 'protest', icon: '🪧', title: '시위대', text: '순방 길에 시위대가 길을 막고 있어요.', opts: [
    { label: '차에서 내려 대표를 만나요(성공 65%)', chance: 0.65, give: { loyalty: 4, approval: 2 }, fail: { loyalty: -2 } },
    { label: '다른 길로 돌아가요', give: { loyalty: -1 } },
  ] },
  { id: 'baby', icon: '🍼', title: '세쌍둥이', text: '이 도시에서 세쌍둥이가 태어났대요!', opts: [
    { label: '축하 선물을 보내요', give: { budget: -0.005, approval: 2, loyalty: 2 } },
    { label: '이름을 지어 줘요', give: { approval: 1, ruby: 3 } },
  ] },
  { id: 'soldier', icon: '🪖', title: '휴가 나온 병사', text: '휴가 나온 병사가 수줍게 인사를 해요.', opts: [
    { label: '부대에 간식을 보내요', give: { budget: -0.005, boosts: 2 } },
    { label: '어깨를 두드려 줘요', give: { loyalty: 1, ruby: 1 } },
  ] },
  { id: 'chip', icon: '🔬', title: '반도체 연구실', text: '대학 연구실에서 새 칩 시제품을 보여 줘요.', opts: [
    { label: '나라가 공동 투자해요', give: { budget: -0.02, res: { 반도체: 5, 갈륨: 2 } } },
    { label: '응원 메시지를 남겨요', give: { boosts: 1 } },
  ] },
  { id: 'fisher', icon: '🦀', title: '대게잡이 배', text: '항구에 들어온 배가 대게를 가득 싣고 왔어요.', opts: [
    { label: '경매를 구경해요', give: { loyalty: 2, res: { 진주: 2 } } },
    { label: '수산물 수출을 밀어 줘요', give: { budget: 0.02 } },
  ] },
  { id: 'lost', icon: '🐶', title: '잃어버린 강아지', text: '울고 있는 아이가 강아지를 잃어버렸대요.', opts: [
    { label: '경호팀과 함께 찾아요(찾을 80%)', chance: 0.8, give: { approval: 3, ruby: 3 }, fail: { loyalty: 1 } },
    { label: '경찰에 맡겨요', give: {} },
  ] },
  { id: 'temple2', icon: '🏯', title: '숨은 유적', text: '공사장에서 옛 유적이 나왔어요. 공사가 멈췄대요.', opts: [
    { label: '발굴을 먼저 해요', give: { culture: 100, budget: -0.01 } },
    { label: '공사를 서둘러요', give: { budget: 0.015, culture: -20 } },
  ] },
  { id: 'rocket', icon: '🚀', title: '로켓 동아리', text: '고등학생 로켓 동아리가 직접 만든 로켓을 쏘아 올린대요.', opts: [
    { label: '발사 버튼을 같이 눌러요(성공 60%)', chance: 0.6, give: { boosts: 2, approval: 2 }, fail: { approval: 1 } },
    { label: '항공우주연구소 견학을 보내 줘요', give: { boosts: 1, ruby: 2 } },
  ] },
  { id: 'wine', icon: '🍷', title: '양조장', text: '작은 양조장이 세계 대회에서 금상을 받았대요.', opts: [
    { label: '수출 길을 열어 줘요', give: { res: { 와인: 4 }, budget: 0.01 } },
    { label: '정상 만찬 술로 써요', give: { culture: 40, ruby: 2 } },
  ] },
];
export const surpriseById = (id: string) => SURPRISES.find((x) => x.id === id) ?? SURPRISES[0];
/** 보상 한 줄 글 */
export function rewardText(r: Reward, budgetPer: number): string {
  const out: string[] = [];
  if (r.ruby) out.push(`💎${r.ruby}`);
  if (r.boosts) out.push(`🎫${r.boosts}`);
  if (r.budget) out.push(`💰${r.budget > 0 ? '+' : '−'}${Math.round(Math.abs(r.budget) * budgetPer).toLocaleString()}`);
  for (const [k, v] of Object.entries(r.res ?? {})) out.push(`${k} +${v}`);
  if (r.loyalty) out.push(`민심 ${r.loyalty > 0 ? '+' : ''}${r.loyalty}`);
  if (r.approval) out.push(`지지도 ${r.approval > 0 ? '+' : ''}${r.approval}`);
  if (r.culture) out.push(`🎭문화 ${r.culture > 0 ? '+' : ''}${r.culture}`);
  return out.join(' · ') || '변화 없음';
}
