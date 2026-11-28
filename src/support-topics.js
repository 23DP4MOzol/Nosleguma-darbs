// Support case topics: shown to users before they message support, and used by the
// admin panel to label, filter and prioritise cases. No imports, so tests can load it.

export const SUPPORT_TOPICS = [
  {
    id: 'product',
    icon: '📦',
    en: 'Product or listing',
    lv: 'Produkts vai sludinājums',
    hintEn: 'Wrong description, broken item, listing problem',
    hintLv: 'Nepareizs apraksts, bojāta prece, problēma ar sludinājumu',
    fields: [
      { id: 'product', type: 'text', en: 'Product name or link', lv: 'Produkta nosaukums vai saite', phEn: 'e.g. iPhone 13 or https://vendly.cc/?product=…', phLv: 'piem., iPhone 13 vai https://vendly.cc/?product=…' }
    ]
  },
  {
    id: 'order',
    icon: '🚚',
    en: 'Order or delivery',
    lv: 'Pasūtījums vai piegāde',
    hintEn: 'Not shipped, not received, tracking, cancellation',
    hintLv: 'Nav nosūtīts, nav saņemts, izsekošana, atcelšana',
    fields: [
      { id: 'order', type: 'text', en: 'Order number', lv: 'Pasūtījuma numurs', phEn: 'e.g. VND-1234 (optional)', phLv: 'piem., VND-1234 (nav obligāti)' }
    ]
  },
  {
    id: 'payment',
    icon: '💳',
    en: 'Payments and balance',
    lv: 'Maksājumi un bilance',
    hintEn: 'Top-up, withdrawal, listing fee, refund',
    hintLv: 'Papildināšana, izmaksa, sludinājuma maksa, atmaksa',
    fields: [
      { id: 'amount', type: 'number', en: 'Amount (€)', lv: 'Summa (€)', phEn: 'optional', phLv: 'nav obligāti' }
    ]
  },
  {
    id: 'messaging',
    icon: '💬',
    en: 'Messaging',
    lv: 'Saziņa',
    hintEn: 'Problem chatting with a buyer or seller',
    hintLv: 'Problēma sarakstē ar pircēju vai pārdevēju',
    fields: [
      { id: 'username', type: 'text', en: 'Other user’s name', lv: 'Otra lietotāja vārds', phEn: 'Username (optional)', phLv: 'Lietotājvārds (nav obligāti)' }
    ]
  },
  {
    id: 'scam',
    icon: '🚩',
    en: 'Scam or report a user',
    lv: 'Krāpšana vai ziņot par lietotāju',
    hintEn: 'Fraud, fake listing, abuse — handled first',
    hintLv: 'Krāpšana, viltots sludinājums, aizskaršana — izskatām pirmos',
    priority: 'high',
    fields: [
      { id: 'username', type: 'text', required: true, en: 'Who is it about?', lv: 'Par ko ir runa?', phEn: 'Username or listing name', phLv: 'Lietotājvārds vai sludinājuma nosaukums' },
      { id: 'paid', type: 'checkbox', en: 'I already paid or sent money', lv: 'Es jau samaksāju vai nosūtīju naudu' }
    ]
  },
  {
    id: 'account',
    icon: '👤',
    en: 'Account and login',
    lv: 'Konts un pieteikšanās',
    hintEn: 'Login, email, password, profile',
    hintLv: 'Pieteikšanās, e-pasts, parole, profils',
    fields: []
  },
  {
    id: 'other',
    icon: '❓',
    en: 'Something else',
    lv: 'Cits jautājums',
    hintEn: 'Ideas, questions, anything else',
    hintLv: 'Idejas, jautājumi, jebkas cits',
    fields: []
  }
];

// Older cases use these values; keep their labels readable in the admin panel.
const LEGACY = {
  general_support: { icon: '🛟', en: 'General', lv: 'Vispārīgi' },
  conversation_report: { icon: '🚩', en: 'Reported chat', lv: 'Ziņots par sarunu' },
  message_report: { icon: '🚩', en: 'Reported message', lv: 'Ziņots par ziņu' }
};

const isLv = (lang) => String(lang || '').toLowerCase().startsWith('lv');

export function getSupportTopic(id) {
  return SUPPORT_TOPICS.find((topic) => topic.id === id) || null;
}

export function supportTopicLabel(id, lang = 'lv') {
  const topic = getSupportTopic(id) || LEGACY[id];
  if (!topic) return id || (isLv(lang) ? 'Vispārīgi' : 'General');
  return `${topic.icon} ${isLv(lang) ? topic.lv : topic.en}`;
}

export function supportTopicText(topic, key, lang) {
  return isLv(lang) ? topic[key + 'Lv'] ?? topic.lv : topic[key + 'En'] ?? topic.en;
}

export const SUPPORT_TOPIC_IDS = [...SUPPORT_TOPICS.map((t) => t.id), ...Object.keys(LEGACY)];
