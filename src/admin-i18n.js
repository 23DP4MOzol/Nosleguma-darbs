// =====================================================================
// Admin panel translation (EN → LV)
// ---------------------------------------------------------------------
// The admin panel's text is written in English directly in admin.html and
// admin.js. Instead of rewriting every template, this module swaps known
// English phrases for Latvian on screen whenever the site language is LV,
// including content that is rendered later (tables, dialogs, toasts).
// Leading emoji/bullets and trailing ":" / "..." are kept as they are.
// Switching back to English restores the original text.
// =====================================================================

const LV = {
  // Navigation & layout
  'Admin Panel': 'Administratora panelis',
  'Admin Dashboard - Vendly': 'Administratora panelis - Vendly',
  'Dashboard': 'Panelis',
  'Dashboard Overview': 'Pārskats',
  'Users': 'Lietotāji',
  'Products': 'Produkti',
  'Orders': 'Pasūtījumi',
  'Transactions': 'Darījumi',
  'Analytics': 'Analītika',
  'Chats': 'Čati',
  'Settings': 'Iestatījumi',
  'Support Tickets': 'Atbalsta pieteikumi',
  'Menu': 'Izvēlne',
  'View Items': 'Skatīt priekšmetus',
  'Sell Items': 'Pārdot priekšmetus',
  'My Orders': 'Mani pasūtījumi',
  'My Products': 'Mani produkti',
  'Notifications': 'Paziņojumi',
  'Login': 'Ieiet',
  'Logout': 'Izrakstīties',
  'Language': 'Valoda',
  'Pages': 'Lapas',
  'Page': 'Lapa',
  'Chat': 'Čats',

  // Dashboard
  'Total Users': 'Lietotāji kopā',
  'Total Products': 'Produkti kopā',
  'Total Revenue': 'Kopējie ieņēmumi',
  "Today's Revenue": 'Šodienas ieņēmumi',
  'Total Orders': 'Pasūtījumi kopā',
  'Total Fees': 'Komisijas kopā',
  'Recent Activities': 'Pēdējās darbības',
  'No recent activities': 'Nav pēdējo darbību',
  'Unable to load recent activities': 'Neizdevās ielādēt pēdējās darbības',
  'Stats refreshed!': 'Statistika atjaunota!',

  // Generic table headers / labels
  'User': 'Lietotājs',
  'Username': 'Lietotājvārds',
  'Email': 'E-pasts',
  'Role': 'Loma',
  'Role:': 'Loma:',
  'Balance': 'Bilance',
  'Joined': 'Pievienojās',
  'Actions': 'Darbības',
  'Action': 'Darbība',
  'Actor': 'Izpildītājs',
  'Amount': 'Summa',
  'Date': 'Datums',
  'Status': 'Statuss',
  'Type': 'Veids',
  'Name': 'Nosaukums',
  'Title': 'Virsraksts',
  'Price': 'Cena',
  'Stock': 'Krājums',
  'Seller': 'Pārdevējs',
  'Buyer': 'Pircējs',
  'Product': 'Produkts',
  'Image': 'Attēls',
  'Condition': 'Stāvoklis',
  'Description': 'Apraksts',
  'Reference': 'Atsauce',
  'Order ID': 'Pasūtījuma ID',
  'Event': 'Notikums',
  'Data': 'Dati',
  'Reason': 'Iemesls',
  'Issue': 'Problēma',
  'Priority': 'Prioritāte',
  'Updated': 'Atjaunināts',
  'Listed': 'Publicēts',
  'Assigned': 'Piešķirts',
  'Transaction Type': 'Darījuma veids',
  'Listing Fee': 'Sludinājuma maksa',
  'Member Since': 'Reģistrējies',
  'From Date': 'No datuma',
  'To Date': 'Līdz datumam',
  'Current Balance': 'Pašreizējā bilance',
  'Total Spent': 'Iztērēts kopā',
  'Total Earned': 'Nopelnīts kopā',
  'Orders Made': 'Veikti pasūtījumi',
  'Products Listed': 'Publicēti produkti',
  'Profile Information': 'Profila informācija',
  'User Balance': 'Lietotāja bilance',

  // Statuses
  'Active': 'Aktīvs',
  'Blocked': 'Bloķēts',
  'Archived': 'Arhivēts',
  'Open': 'Atvērts',
  'In Progress': 'Tiek apstrādāts',
  'Not Taken': 'Nav pieņemts',
  'Unassigned': 'Nav piešķirts',
  'Cancelled': 'Atcelts',
  'Sold Out': 'Izpārdots',
  'Admin': 'Administrators',
  'Admin User': 'Administrators',
  'Done': 'Pabeigts',

  // Filters
  'Search': 'Meklēt',
  'Search by email or username...': 'Meklēt pēc e-pasta vai lietotājvārda...',
  'Search by email or username': 'Meklēt pēc e-pasta vai lietotājvārda',
  'Search by user, product, or last message...': 'Meklēt pēc lietotāja, produkta vai pēdējās ziņas...',
  'Search by user, product, or last message': 'Meklēt pēc lietotāja, produkta vai pēdējās ziņas',
  'Search products...': 'Meklēt produktus...',
  'Search products': 'Meklēt produktus',
  'All Roles': 'Visas lomas',
  'All Statuses': 'Visi statusi',
  'All Types': 'Visi veidi',
  'All Products': 'Visi produkti',
  'All Amounts': 'Visas summas',
  'All Chat Types': 'Visi čatu veidi',
  'Apply Filters': 'Lietot filtrus',
  'Apply': 'Lietot',
  'Clear': 'Notīrīt',
  'Export CSV': 'Eksportēt CSV',

  // Buttons
  'View': 'Skatīt',
  'Edit': 'Rediģēt',
  'Delete': 'Dzēst',
  'Save': 'Saglabāt',
  'Cancel': 'Atcelt',
  'Confirm': 'Apstiprināt',
  'Continue': 'Turpināt',
  'Create': 'Izveidot',
  'Reload': 'Pārlādēt',
  'Resolve': 'Atrisināt',
  'Mark Done': 'Atzīmēt kā pabeigtu',
  'Promote': 'Paaugstināt',
  'Demote': 'Pazemināt',
  'Promote to Admin': 'Padarīt par administratoru',
  'Demote Admin': 'Noņemt administratora tiesības',
  'Delete Admin': 'Dzēst administratoru',
  'Delete Admin User': 'Dzēst administratoru',
  'Delete User': 'Dzēst lietotāju',
  'Delete Product': 'Dzēst produktu',
  'Edit Balance': 'Labot bilanci',
  'Change Status': 'Mainīt statusu',
  'Update Stock': 'Atjaunināt krājumu',
  'Set Product Status': 'Iestatīt produkta statusu',
  'Recalculate': 'Pārrēķināt',
  'Recalculate Balance': 'Pārrēķināt bilanci',
  'Open User': 'Atvērt lietotāju',
  'Open Support': 'Atvērt atbalstu',
  'Open Admin Room': 'Atvērt administratoru telpu',
  'Send To Team Room': 'Sūtīt komandas telpā',
  'Yes, delete': 'Jā, dzēst',
  'Yes, reset': 'Jā, atiestatīt',
  'Select User': 'Izvēlieties lietotāju',

  // Section titles
  'User Management': 'Lietotāju pārvaldība',
  'Manage user roles, delete users, and admin control': 'Pārvaldiet lietotāju lomas, dzēsiet lietotājus un administratoru tiesības',
  'Product Management': 'Produktu pārvaldība',
  'Order Management': 'Pasūtījumu pārvaldība',
  'Transaction Management': 'Darījumu pārvaldība',
  'Monitor all deposits, withdrawals, purchases, sales, and fees': 'Pārraugiet visas iemaksas, izmaksas, pirkumus, pārdošanu un komisijas',
  'All User Transactions': 'Visu lietotāju darījumi',
  'Analytics & Reports': 'Analītika un pārskati',
  'Revenue by Month': 'Ieņēmumi pa mēnešiem',
  'Platform Stats': 'Platformas statistika',
  'Chat Moderation': 'Čatu moderēšana',
  'User Chats': 'Lietotāju čati',
  'Support Cases': 'Atbalsta pieteikumi',
  'Support Team Room': 'Atbalsta komandas telpa',
  'Admin Room': 'Administratoru telpa',
  'Conversations': 'Sarunas',
  'Review incoming support requests and resolve open tickets': 'Pārskatiet ienākošos atbalsta pieprasījumus un atrisiniet atvērtos pieteikumus',
  'Platform Settings': 'Platformas iestatījumi',
  'Save Platform Settings': 'Saglabāt platformas iestatījumus',
  'Feature Toggles': 'Funkciju slēdži',
  'Website Warning Banner': 'Vietnes brīdinājuma josla',
  'Enable warning banner': 'Ieslēgt brīdinājuma joslu',
  'Type the warning text that should appear on every page...': 'Ierakstiet brīdinājuma tekstu, kas būs redzams katrā lapā...',
  'System Health': 'Sistēmas stāvoklis',
  'Monitor and maintain system health': 'Pārraugiet un uzturiet sistēmas stāvokli',
  'System Tools': 'Sistēmas rīki',
  'Manual Admin Actions': 'Manuālas administratora darbības',
  'Use these tools carefully - they directly modify user data': 'Lietojiet šos rīkus uzmanīgi — tie tieši maina lietotāju datus',
  'Balance Management': 'Bilances pārvaldība',
  'Balance Management:': 'Bilances pārvaldība:',
  'User Management:': 'Lietotāju pārvaldība:',
  'Adjust User Balance': 'Labot lietotāja bilanci',
  'Adjust user balances, add funds, or subtract balance': 'Labojiet lietotāju bilances, pievienojiet vai atņemiet līdzekļus',
  'Balance Action': 'Bilances darbība',
  'Bulk Adjust All Users': 'Labot visu lietotāju bilances',
  'Bulk Adjust Balances': 'Labot visas bilances',
  'Create Transaction': 'Izveidot darījumu',
  'Create manual transactions, deposits, withdrawals, and refunds': 'Izveidojiet manuālus darījumus, iemaksas, izmaksas un atmaksas',
  'Statistics & Revenue': 'Statistika un ieņēmumi',
  'Reset dashboard statistics and revenue tracking': 'Atiestatiet paneļa statistiku un ieņēmumu uzskaiti',
  'Reset Options:': 'Atiestatīšanas iespējas:',
  'Reset Dashboard Stats': 'Atiestatīt paneļa statistiku',
  'Reset Total Revenue': 'Atiestatīt kopējos ieņēmumus',
  'Reset All Statistics': 'Atiestatīt visu statistiku',
  'Reset Statistics': 'Atiestatīt statistiku',
  'Reset User Transactions': 'Atiestatīt lietotāju darījumus',
  'Reset transaction history and audit logs': 'Atiestatiet darījumu vēsturi un audita žurnālus',
  'Reset All Transactions': 'Atiestatīt visus darījumus',
  'Clear History': 'Notīrīt vēsturi',
  'Clear Transaction History': 'Notīrīt darījumu vēsturi',
  'Delete Old Audit Logs': 'Dzēst vecos audita ierakstus',
  'Delete Logs Older Than 14 Days': 'Dzēst ierakstus, kas vecāki par 14 dienām',
  'Refresh Audit Logs': 'Atjaunot audita ierakstus',
  'DANGER ZONE - Complete Data Wipe': 'BĪSTAMĀ ZONA — pilnīga datu dzēšana',
  'DELETE EVERYTHING': 'DZĒST VISU',
  'Delete Everything': 'Dzēst visu',
  'DANGER:': 'BRĪDINĀJUMS:',
  'WARNING: These actions are COMPLETELY IRREVERSIBLE!': 'BRĪDINĀJUMS: šīs darbības ir PILNĪGI NEATGRIEZENISKAS!',
  'Always confirm twice before irreversible actions!': 'Pirms neatgriezeniskām darbībām vienmēr apstipriniet divreiz!',
  'Quick Reference': 'Īsa uzziņa',
  'Adjust: Add/subtract balance': 'Labot: pievienot/atņemt bilanci',
  'Bulk: Apply to all users': 'Visiem: piemērot visiem lietotājiem',
  'Dashboard: All stats': 'Panelis: visa statistika',
  'Delete Everything: Full wipe': 'Dzēst visu: pilnīga notīrīšana',
  'Delete User: Remove with data': 'Dzēst lietotāju: dzēst kopā ar datiem',
  'Demote: Remove admin status': 'Pazemināt: noņemt administratora statusu',
  'Promote: Make admin': 'Paaugstināt: padarīt par administratoru',
  'Recalculate: Fix sync issues': 'Pārrēķināt: novērst sinhronizācijas kļūdas',
  'Requires triple confirmation': 'Nepieciešams trīskāršs apstiprinājums',
  'Revenue: Zero out income': 'Ieņēmumi: nulles ieņēmumi',
  'Transactions: Clear history': 'Darījumi: notīrīt vēsturi',
  'Type YES to proceed': 'Ierakstiet YES, lai turpinātu',

  // Transaction types
  'Top-up': 'Papildināšana',
  'Deposit': 'Iemaksa',
  'Withdrawal': 'Izmaksa',
  'Purchase': 'Pirkums',
  'Sale': 'Pārdošana',
  'Fee': 'Komisija',
  'Refund': 'Atmaksa',
  'Transfer': 'Pārskaitījums',
  'Income (+)': 'Ienākumi (+)',
  'Expenses (-)': 'Izdevumi (-)',
  'Top-ups Added': 'Papildināts',

  // Loading / empty states
  'Loading...': 'Ielādē...',
  'Loading': 'Ielādē',
  'Loading transactions...': 'Ielādē darījumus...',
  'Loading analytics...': 'Ielādē analītiku...',
  'Loading audit logs...': 'Ielādē audita ierakstus...',
  'Loading conversations...': 'Ielādē sarunas...',
  'Loading platform settings...': 'Ielādē platformas iestatījumus...',
  'Loading support cases...': 'Ielādē atbalsta pieteikumus...',
  'Loading support tickets...': 'Ielādē atbalsta pieteikumus...',
  'No users found': 'Lietotāji nav atrasti',
  'No products found': 'Produkti nav atrasti',
  'No products listed': 'Nav publicētu produktu',
  'No orders found': 'Pasūtījumi nav atrasti',
  'No transactions': 'Nav darījumu',
  'No transactions to display': 'Nav darījumu, ko parādīt',
  'No purchase history': 'Nav pirkumu vēstures',
  'No revenue data': 'Nav ieņēmumu datu',
  'No conversations': 'Nav sarunu',
  'No conversations found': 'Sarunas nav atrastas',
  'No messages in this conversation.': 'Šajā sarunā nav ziņu.',
  'No messages in this support case yet.': 'Šajā pieteikumā vēl nav ziņu.',
  'No support cases found': 'Atbalsta pieteikumi nav atrasti',
  'No support tickets': 'Nav atbalsta pieteikumu',
  'No admin users found': 'Administratori nav atrasti',
  'No admin messages yet.': 'Vēl nav administratoru ziņu.',
  'No audit entries in the last 14 days': 'Pēdējās 14 dienās nav audita ierakstu',
  'No audit logs found for the last 14 days.': 'Pēdējās 14 dienās audita ieraksti nav atrasti.',
  'Support cases are shown above.': 'Atbalsta pieteikumi ir redzami augstāk.',
  'Switch the chat type filter to Support Cases to manage support work.': 'Lai pārvaldītu atbalsta darbu, čata veida filtrā izvēlieties "Atbalsta pieteikumi".',
  'Use "Open Admin Room" to join the internal team chat.': 'Izmantojiet "Atvērt administratoru telpu", lai pievienotos iekšējam komandas čatam.',
  'Shared room for admins to coordinate support work. Images and files are supported after the SQL migration is applied.': 'Kopīga telpa administratoriem atbalsta darba koordinēšanai. Attēli un faili darbojas pēc SQL migrācijas.',
  'Write an internal admin note...': 'Uzrakstiet iekšēju piezīmi...',
  'Data cleanup feature coming soon': 'Datu tīrīšanas funkcija drīzumā',

  // Dialogs & messages
  'Access denied. Admin privileges required.': 'Piekļuve liegta. Nepieciešamas administratora tiesības.',
  'Are you sure?': 'Vai esat pārliecināts?',
  'Are you absolutely sure?': 'Vai esat pilnīgi pārliecināts?',
  'Final Confirmation': 'Galīgais apstiprinājums',
  'FINAL CONFIRMATION': 'GALĪGAIS APSTIPRINĀJUMS',
  'FINAL CONFIRMATION: Are you sure?': 'GALĪGAIS APSTIPRINĀJUMS: vai esat pārliecināts?',
  'FINAL CONFIRMATION: Are you absolutely sure? This cannot be undone!': 'GALĪGAIS APSTIPRINĀJUMS: vai esat pilnīgi pārliecināts? To nevarēs atsaukt!',
  'FINAL CONFIRMATION - This cannot be undone!': 'GALĪGAIS APSTIPRINĀJUMS — to nevarēs atsaukt!',
  'FINAL CONFIRMATION - Type YES to confirm you want to DELETE EVERYTHING': 'GALĪGAIS APSTIPRINĀJUMS — ierakstiet YES, lai apstiprinātu, ka vēlaties DZĒST VISU',
  'Confirm Balance Change': 'Apstiprināt bilances maiņu',
  'Are you sure you want to CLEAR ALL transaction history? This action cannot be undone!': 'Vai tiešām vēlaties NOTĪRĪT VISU darījumu vēsturi? Šo darbību nevarēs atsaukt!',
  'Are you sure you want to DELETE this user? This cannot be undone! All their data (balance, products, orders) will be removed.': 'Vai tiešām vēlaties DZĒST šo lietotāju? To nevarēs atsaukt! Visi viņa dati (bilance, produkti, pasūtījumi) tiks dzēsti.',
  'Delete this product?': 'Dzēst šo produktu?',
  'Delete audit logs older than 14 days?': 'Dzēst audita ierakstus, kas vecāki par 14 dienām?',
  'Apply these settings to the website now?': 'Piemērot šos iestatījumus vietnei tagad?',
  'Enter amount to add/subtract from all users (use negative for subtract):': 'Ievadiet summu, ko pievienot/atņemt visiem lietotājiem (atņemšanai izmantojiet negatīvu skaitli):',
  'Reason for bulk adjustment:': 'Iemesls bilanču labošanai:',
  'Enter product status: active, hidden, or sold': 'Ievadiet produkta statusu: active, hidden vai sold',
  'Enter the new stock amount:': 'Ievadiet jauno krājuma daudzumu:',
  'Status must be active, hidden, or sold.': 'Statusam jābūt active, hidden vai sold.',
  'Stock must be 0 or higher.': 'Krājumam jābūt 0 vai lielākam.',
  'Invalid amount': 'Nederīga summa',
  'Invalid balance amount': 'Nederīga bilances summa',
  'User not found': 'Lietotājs nav atrasts',
  'Admin not found': 'Administrators nav atrasts',
  'Product status updated.': 'Produkta statuss atjaunināts.',
  'Product stock updated.': 'Produkta krājums atjaunināts.',
  'Platform settings saved. The website will pick these up automatically.': 'Platformas iestatījumi saglabāti. Vietne tos izmantos automātiski.',
  'Old audit logs deleted (older than 14 days).': 'Vecie audita ieraksti (vecāki par 14 dienām) dzēsti.',
  'User deleted successfully (including all their products, orders, and transactions)': 'Lietotājs veiksmīgi dzēsts (kopā ar visiem produktiem, pasūtījumiem un darījumiem)',
  'ALL DATA DELETED - System reset to admin-only': 'VISI DATI DZĒSTI — sistēma atiestatīta (palika tikai administratori)',
  'Add a message or file first.': 'Vispirms pievienojiet ziņu vai failu.',
  'Message sent, but attachment columns are missing. Run the Supabase SQL file to enable file support.': 'Ziņa nosūtīta, bet trūkst pielikumu kolonnu. Palaidiet Supabase SQL failu, lai ieslēgtu failu atbalstu.',
  'No transactions to export. Apply filters and load transactions first.': 'Nav darījumu eksportēšanai. Vispirms lietojiet filtrus un ielādējiet darījumus.',
  'Error loading support cases. Run the support chat schema SQL if this is a new setup.': 'Neizdevās ielādēt atbalsta pieteikumus. Ja šī ir jauna uzstādīšana, palaidiet atbalsta čata SQL.',
  'Success': 'Izdevās',
  'Error': 'Kļūda',
  'Error:': 'Kļūda:',
  'Warning': 'Brīdinājums',

  // Raw transaction type codes shown in tables
  'deposit': 'iemaksa',
  'withdrawal': 'izmaksa',
  'fee': 'komisija',
  'purchase': 'pirkums',
  'sale': 'pārdošana',
  'refund': 'atmaksa',
  'transfer': 'pārskaitījums',
  'topup': 'papildināšana',
  'top_up': 'papildināšana',
  'escrow_hold': 'darījuma konts (ieturēts)',
  'escrow_release': 'darījuma konts (izmaksāts)',
  'escrow_refund': 'darījuma konts (atmaksāts)',
  'listing_fee': 'sludinājuma maksa'
};

// Messages that start with a fixed phrase followed by details (e.g. "Error deleting user: …").
const LV_PREFIX = {
  'Error clearing transaction history:': 'Kļūda, notīrot darījumu vēsturi:',
  'Error deleting audit logs:': 'Kļūda, dzēšot audita ierakstus:',
  'Error deleting user:': 'Kļūda, dzēšot lietotāju:',
  'Error loading analytics': 'Kļūda, ielādējot analītiku',
  'Error loading conversations': 'Kļūda, ielādējot sarunas',
  'Error loading messages:': 'Kļūda, ielādējot ziņas:',
  'Error loading product:': 'Kļūda, ielādējot produktu:',
  'Error loading support case:': 'Kļūda, ielādējot atbalsta pieteikumu:',
  'Error loading tickets': 'Kļūda, ielādējot pieteikumus',
  'Error loading transaction:': 'Kļūda, ielādējot darījumu:',
  'Error loading transactions:': 'Kļūda, ielādējot darījumus:',
  'Error marking support case done:': 'Kļūda, atzīmējot pieteikumu kā pabeigtu:',
  'Error opening admin room:': 'Kļūda, atverot administratoru telpu:',
  'Error resolving ticket:': 'Kļūda, atrisinot pieteikumu:',
  'Error saving platform settings:': 'Kļūda, saglabājot platformas iestatījumus:',
  'Error taking support case:': 'Kļūda, pieņemot atbalsta pieteikumu:',
  'Error updating balance:': 'Kļūda, atjauninot bilanci:',
  'Error updating product status:': 'Kļūda, atjauninot produkta statusu:',
  'Error updating stock:': 'Kļūda, atjauninot krājumu:',
  'Balance recalculated for': 'Bilance pārrēķināta lietotājam',
  'User statistics reset for': 'Statistika atiestatīta lietotājam',
  'Assigned to': 'Piešķirts:',
  'Total:': 'Kopā:'
};

const PREFIXES = Object.entries(LV_PREFIX).sort((a, b) => b[0].length - a[0].length);

// Leading emoji/symbols/bullets and trailing ":" / "…" / "..." stay untouched.
const SPLIT_RE = /^([\s\p{Extended_Pictographic}\p{Emoji_Presentation}️‍⃣•·✓✗×←→↔↩⏳☰⬆⬇➕❌⚠]*)([\s\S]*?)(\s*(?::|\.\.\.|…)?\s*)$/u;

export function translateAdminText(text) {
  if (!text || !/[A-Za-z]{2}/.test(text)) return null;
  const match = SPLIT_RE.exec(text);
  if (!match) return null;
  const [, lead, core, tail] = match;
  if (!core) return null;
  // Exact (case-sensitive) matches only, so a user called "admin" keeps their name.
  const exact = LV[core] || LV[core + tail.trim()];
  if (exact) {
    // If the dictionary entry already contains the trailing punctuation, don't add it twice.
    const endsWithTail = tail.trim() && exact.endsWith(tail.trim());
    return lead + exact + (endsWithTail ? tail.replace(tail.trim(), '') : tail);
  }
  for (const [en, lv] of PREFIXES) {
    if (core.startsWith(en) || (core + tail).startsWith(en)) {
      const full = core + tail;
      return lead + lv + full.slice(en.length);
    }
  }
  return null;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const originals = new WeakMap(); // text node / element → original English text
const originalAttrs = new WeakMap();
const ATTRS = ['placeholder', 'title', 'aria-label'];

function currentLang() {
  try {
    return (document.documentElement.lang || localStorage.getItem('language') || 'lv').slice(0, 2);
  } catch (e) {
    return 'lv';
  }
}

function shouldSkip(el) {
  return !el || SKIP_TAGS.has(el.tagName) || el.isContentEditable
    || el.closest('[data-no-translate], .chat-message-text, .message-text, .admin-chat-message-body');
}

function applyToTextNode(node, lang) {
  if (shouldSkip(node.parentElement)) return;
  let original = originals.get(node);
  const current = node.nodeValue;
  // The app changed this node's text since we last saw it → treat the new text as original.
  if (original === undefined || (current !== original && current !== node.__vendlyLv)) {
    original = current;
    originals.set(node, original);
  }
  if (lang === 'lv') {
    const lv = translateAdminText(original);
    if (lv && lv !== current) {
      node.__vendlyLv = lv;
      node.nodeValue = lv;
    }
  } else if (current !== original) {
    node.nodeValue = original;
  }
}

function applyToAttributes(el, lang) {
  if (shouldSkip(el)) return;
  let saved = originalAttrs.get(el);
  for (const attr of ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const value = el.getAttribute(attr);
    if (!saved) { saved = {}; originalAttrs.set(el, saved); }
    if (saved[attr] === undefined || (value !== saved[attr] && value !== saved[attr + ':lv'])) saved[attr] = value;
    if (lang === 'lv') {
      const lv = translateAdminText(saved[attr]);
      if (lv) { saved[attr + ':lv'] = lv; if (value !== lv) el.setAttribute(attr, lv); }
    } else if (value !== saved[attr]) {
      el.setAttribute(attr, saved[attr]);
    }
  }
}

function translateTree(root, lang) {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) { applyToTextNode(root, lang); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  applyToAttributes(root, lang);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) applyToTextNode(node, lang);
    else applyToAttributes(node, lang);
    node = walker.nextNode();
  }
}

let scheduled = false;
const pending = new Set();

export function initAdminTranslation() {
  if (typeof document === 'undefined' || window.__vendlyAdminI18n) return;
  window.__vendlyAdminI18n = true;

  const run = () => {
    const lang = currentLang();
    translateTree(document.body, lang);
    const title = document.querySelector('title');
    if (title) translateTree(title, lang);
  };
  run();

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') pending.add(m.target);
      else if (m.type === 'attributes') pending.add(m.target);
      else m.addedNodes.forEach((n) => pending.add(n));
    }
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      const lang = currentLang();
      const nodes = [...pending];
      pending.clear();
      observer.disconnect();
      nodes.forEach((n) => { if (n.isConnected) translateTree(n, lang); });
      observe();
    });
  });
  const observe = () => observer.observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS
  });
  observe();

  window.addEventListener('vendly:languagechange', () => {
    observer.disconnect();
    run();
    observe();
  });
  // The language <select> may change <html lang> without the custom event.
  new MutationObserver(() => { observer.disconnect(); run(); observe(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}
