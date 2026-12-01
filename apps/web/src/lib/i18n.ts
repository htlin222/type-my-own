import { useCallback, useMemo } from 'react'
import { useSettings, type Locale } from './settings'

// English is the key. A missing translation falls back to English rather than breaking.
const ZH: Record<string, string> = {
  Shelf: '書架', 'Add a book': '加入書籍', Progress: '進度', People: '同好', Settings: '設定', Main: '主選單',
  'Sign in to open your shelf': '登入後開啟你的書架', 'This library is private. Sign in with an email address on its guest list.': '這是私人書庫，請用許可名單上的 Email 登入。', 'Sign in': '登入',
  'Nothing at this address': '這個網址沒有東西', 'Back to your shelf': '回到書架',
  'Unknown author': '作者不詳', 'shared by': '分享者', 'Typed so far': '已打字進度', Finished: '已完成', 'Not started': '尚未開始', characters: '字元',
  'You were typing': '上次打到', Chapter: '章節', 'Keep typing': '繼續打字', 'Your shelf': '你的書架',
  'Your shelf is empty': '書架還是空的', 'Add a file, paste a passage, or pick a classic from Project Gutenberg.': '加入檔案、貼上一段文字，或從古騰堡計畫挑一本經典。',
  'Loading your shelf': '正在載入書架', 'Reload shelf': '重新載入書架',
  'A new version is available.': '有新版本可用。', 'Refresh page': '重新整理頁面', Later: '稍後',
  'Options for': '選項：', 'Stop sharing': '停止分享', 'Share with everyone here': '分享給這裡的所有人', 'Download original file': '下載原始檔案',
  'Remove this book, its file, and your progress in it? This cannot be undone.': '要移除這本書、它的檔案和你的進度嗎？此動作無法復原。',
  'Take this book off your shelf? Your progress in it will be removed.': '要把這本書從書架拿掉嗎？你在這本書的進度會被移除。', 'Remove book': '移除書籍', 'Take off my shelf': '從我的書架拿掉',
  File: '檔案', 'Pasted text': '貼上文字', 'Project Gutenberg': '古騰堡計畫', Wikipedia: '維基百科', 'Shared shelf': '共享書架',
  Imports: '匯入結果', Queued: '等待匯入', 'Reading file': '正在讀取檔案', 'Saving to shelf': '正在儲存到書架', 'Import failed': '匯入失敗',
  'Text and original file saved': '已儲存文字和原始檔案', 'Text saved': '已儲存文字',
  'Start typing': '開始打字', 'Drop your files here': '把檔案拖到這裡', 'Choose files': '選擇檔案',
  'DRM-free EPUB, TXT, or Markdown. Up to {size} MB per file.': '支援無 DRM 的 EPUB、TXT 或 Markdown，每個檔案最多 {size} MB。',
  'Keep the original file': '保留原始檔案', 'The extracted text is saved to your shelf. Keep the original to download it later.': '擷取的文字會存到書架。勾選後，日後也能下載原始檔案。',
  '(optional)': '（選填）', '{count} character': '{count} 個字元', '{count} characters': '{count} 個字元',
  'Shorten the text to {limit} characters.': '請將文字縮短至 {limit} 個字元以內。', 'The pasted text is too long.': '貼上的文字超過長度上限。',
  Title: '標題', Text: '內文', 'Add to shelf': '加入書架', 'Title, author, book link, or ID': '書名、作者、書籍連結或編號', 'Search Project Gutenberg': '搜尋古騰堡計畫', Search: '搜尋',
  'Search the catalog or enter a Project Gutenberg book link or ID.': '搜尋目錄，或輸入古騰堡計畫的書籍連結或編號。',
  'The full catalog is temporarily unavailable. Search featured books below or enter a book link or ID.': '完整目錄暫時無法使用。你可以搜尋下方的精選書籍，或輸入書籍連結或編號。', Searching: '搜尋中',
  'No books match that search.': '找不到符合的書。', Language: '語言', 'Any topic': '任何主題', 'Search Wikipedia': '搜尋維基百科', 'Articles make good short sessions.': '條目很適合短時間練習。',
  'No articles match that search.': '找不到符合的條目。', words: '字',
  'Books that people in this library chose to share. Opening one puts it on your shelf.': '這個書庫裡大家選擇分享的書。打開就會放上你的書架。', 'Most typed': '最多人打', Newest: '最新',
  'Nobody has shared a book yet. Share one of yours from its options on the shelf.': '還沒有人分享書。可以從書架上的選項分享你的書。',
  'This book could not be opened': '無法開啟這本書', 'Opening the book': '正在開啟書籍', accuracy: '正確率', 'of the book': '全書進度', level: '等級', 'typing time': '打字時間',
  Notes: '筆記', 'Look and sound': '外觀與聲音', Zen: '專注', 'You typed the whole book': '你打完整本書了', 'Type it again': '再打一次',
  'Earlier paragraphs are folded away.': '較早的段落已收合。', 'Type from here': '從這裡開始打', 'Type from paragraph': '從此段開始打：第', 'Type the highlighted paragraph': '輸入目前的段落',
  'Press any key to keep typing': '按任意鍵繼續打字', 'Leave zen': '離開專注模式', Highlight: '畫線', Chapters: '章節', Close: '關閉',
  'Select any passage you are not typing right now and choose Highlight. Your highlights and notes collect here.': '選取任何不是正在輸入的段落文字，再按「畫線」。你的畫線和筆記會收在這裡。',
  Copied: '已複製', 'Copy all as Markdown': '全部複製為 Markdown', 'Add a note': '加上筆記', Note: '筆記', 'Remove highlight': '移除畫線',
  Appearance: '外觀', Theme: '主題', Custom: '自訂', Page: '頁面', 'Typed text': '已輸入文字', 'Untyped text': '未輸入文字', Mistakes: '錯誤', 'Book typeface': '內文字體',
  'Text size': '文字大小', 'Line length': '行寬', Caret: '游標', Line: '直線', Block: '方塊', Underline: '底線', 'Glide the caret between letters': '游標在字母間平滑移動',
  Typing: '打字', 'When you mistype': '打錯時', 'Fix it before the next paragraph': '改正後才能進入下一段', 'Wrong keys do not land': '錯的按鍵不會輸入', 'Leave it and keep going': '留著錯誤繼續打',
  'Forgiving punctuation': '寬鬆標點', 'Straight quotes count as curly ones, a hyphen counts as any dash, and half-width punctuation counts as full-width.': '直引號視同彎引號、連字號視同各種破折號、半形標點視同全形標點。',
  'Speed unit': '速度單位', 'Words per minute': '每分鐘字數 (WPM)', 'Characters per minute': '每分鐘字元數 (CPM)', 'Numbers shown while typing': '打字時顯示的數字',
  Speed: '速度', Accuracy: '正確率', XP: '經驗值', 'Typing time': '打字時間', 'Where the numbers sit': '數字顯示位置', Top: '上方', Bottom: '下方', Hidden: '隱藏',
  Sound: '聲音', 'Key sound': '按鍵聲', Off: '關閉', Soft: '輕柔', Mechanical: '機械鍵盤', Typewriter: '打字機', 'Key volume': '按鍵音量', 'Play a low note on mistakes': '打錯時播放低音',
  'Background sound': '背景聲', Rain: '雨聲', 'Brown noise': '棕噪音', 'Pink noise': '粉紅噪音', 'Background volume': '背景音量', 'Sounds start with your next keystroke.': '聲音會在下一次按鍵時開始。',
  'This removes your books, files, progress, notes and account from this library. Type DELETE to confirm.': '這會從書庫移除你的書、檔案、進度、筆記和帳號。輸入 DELETE 確認。',
  'Interface language': '介面語言', Profile: '個人資料', 'Name saved': '名稱已儲存', 'Name shown to others': '顯示給其他人的名稱', 'Save name': '儲存名稱',
  'Show me on the People page': '在「同好」頁面顯示我', 'Others in this library see your name, XP and the title you are typing. Turn this off to type unseen.': '書庫裡的其他人會看到你的名稱、經驗值和正在打的書名。關閉後就不會被看到。',
  'Your data': '你的資料',
  'Book text and files are stored in R2, and account data in D1. Workers AI may process short excerpts. Vocabulary lookup may send the selected word or phrase to a public dictionary or translation service.': '書籍文字與檔案存放在 R2，帳號資料存放在 D1。Workers AI 可能會處理短篇摘錄。查詢時，選取的單字或片語可能會傳給公開字典或翻譯服務。',
  'Download everything as JSON': '下載全部資料 (JSON)', 'Delete my account and data': '刪除我的帳號與資料',
  'All time': '全部時間', 'Last 7 days': '最近 7 天', 'Only people I follow': '只看我追蹤的人',
  'You are the only one here so far. Add someone to the Cloudflare Access guest list and they will appear after their first visit.': '目前只有你。把其他人加進 Cloudflare Access 許可名單，他們第一次造訪後就會出現。',
  you: '你', 'Typing now': '正在打', 'Last typed': '最近在打', 'Has not started a book': '還沒開始打書', Following: '追蹤中', Follow: '追蹤',
  'Adding things up': '統計中', 'Nothing to show yet. Type a few paragraphs and your speed, accuracy and weak letter pairs will appear here.': '還沒有資料。打幾段之後，速度、正確率和較弱的字母組合會顯示在這裡。',
  'Average speed': '平均速度', 'Best session': '最佳單次', Characters: '字元數', 'Day streak': '連續天數', Level: '等級', 'to the next level': '升到下一級',
  'The past year': '過去一年', 'Characters typed each day over the past year': '過去一年每天輸入的字元數', 'Speed by day': '每日速度', 'Speed on each day you typed': '每個打字日的速度',
  'Type on two different days to see a trend.': '在兩個不同的日子打字後，就能看到趨勢。', 'Letter combinations to practise': '需要練習的字母組合', Pairs: '雙字母', Triples: '三字母',
  'Keep typing: a combination needs to come up eight times before it is measured.': '繼續打：一個組合要出現八次才會開始計算。', 'Most often mistyped': '最常打錯', 'No mistakes recorded yet.': '還沒有錯誤紀錄。',
  'Word test': '單字測驗', 'Complete the words': '完成單字', 'Back to typing': '回到打字', 'Check answers': '對答案', 'Another passage': '換一段',
  'Type the missing letters. The first sentence is complete; after it, ten words have lost their second half.': '輸入缺少的字母。第一句是完整的；之後有十個字少了後半。',
  'Writing a passage from these pages': '正在用這幾頁的內容出題', 'Missing letters of word': '缺字母的單字',
  'These pages cannot make a test. It needs a few sentences of English text; try again further into the book.': '這幾頁無法出題。需要幾句英文內容，請往後打一些再試。',
  'Rewritten from the pages you are typing by Workers AI. The gaps follow a fixed rule, so the answers are exact.': '由 Workers AI 根據你正在打的內容改寫。挖空依固定規則產生，所以答案是精確的。',
  'Quoted directly from the pages you are typing.': '直接取自你正在打的內容。', 'Word tests': '單字測驗', taken: '次',
  Words: '單字', 'Look up': '查詢', 'Looking it up': '查詢中', Meaning: '意思', 'No definition found. Write your own.': '查不到解釋，可以自己寫。', 'Save word': '儲存單字', 'Saved for review': '已存入複習',
  'No Traditional Chinese definition found. Write your own.': '找不到繁中釋義，可以自行填寫。',
  'Due now': '現在到期', In: '再', day: '天', days: '天', 'to review': '個待複習', 'No meaning saved. Recall the word from its sentence.': '沒有存意思。請從句子回想這個字。',
  'The word is': '答案是', 'Type it once to continue.': '輸入一次後繼續。', 'Type the missing word': '輸入缺少的單字', Check: '確認',
  'No saved words yet. In a book, double-click a word you are not typing and choose Look up.': '還沒有儲存單字。在書裡對不是正在輸入的字按兩下，再選「查詢」。',
  'Nothing is due. Saved words come back here when it is time to recall them.': '目前沒有到期的單字。該複習時，單字會回到這裡。', 'Your list': '你的單字表', Remove: '移除',
  'Back to progress': '回到進度', 'Drill done': '練習完成', Drill: '練習', From: '取自', 'Choosing sentences': '正在挑選句子', 'Drill these in sentences from my book': '用我書裡的句子練習這些組合',
  'Your recent books have too few English sentences with these combinations. Type a little more and try again.': '你最近的書裡含這些組合的英文句子太少。多打一些再試。',
  'Words saved': '已存單字', due: '個到期',
  Slowest: '最慢', of: '共', 'Time in each book': '每本書的時間',
  'Carbon Copy': '複寫紙', Blueprint: '藍圖', Paper: '紙白', Sepia: '復古棕', Phosphor: '螢光綠', '水墨 Ink Wash': '水墨',
  'System serif': '系統襯線字體', 'System sans': '系統無襯線字體',
  'Options for {title}': '{title}的選項', 'Chapter {number}': '第 {number} 章',
  'Type from paragraph {number}': '從第 {number} 段開始打',
  'Missing letters of word {number}: {word}…': '第 {number} 個單字的缺漏字母：{word}…',
  'Remove {word}': '移除「{word}」', 'Look up: {word}': '查詢「{word}」',
  '{count} to review': '{count} 個待複習', '{count} due': '{count} 個到期', '{count} taken': '已做 {count} 次',
  '{min} to {max} {unit}': '{min} 至 {max} {unit}', 'Level {number}': '第 {number} 級', 'level {number}': '第 {number} 級',
  '{xp} XP. {remaining} to the next level.': '{xp} 經驗值，還差 {remaining} 升到下一級。',
  'Typing now: {title}': '正在打：{title}', 'Last typed: {title}': '最近打過：{title}', 'shared by {name}': '由 {name} 分享',
  'You are offline. Typing still works; changes sync when you reconnect.': '目前離線。你仍可打字，重新連線後會同步變更。',
  'The server answered {status}.': '伺服器回傳狀態碼 {status}。',
  '{host} did not answer. Try again in a moment.': '{host} 沒有回應，請稍後再試。',
  'Something went wrong on the server.': '伺服器發生錯誤。',
  'Sign in through Cloudflare Access to use this app.': '請透過 Cloudflare Access 登入後再使用。',
  'That book is not on any shelf you can see.': '找不到這本書，或你沒有查看權限。',
  'That book is larger than 25 MB of text.': '這本書的文字超過 25 MB。',
  'The original file is larger than 50 MB.': '原始檔案超過 50 MB。',
  'The upload was incomplete. Try importing the file again.': '上傳未完成，請重新匯入檔案。',
  'The text of this book is missing from storage.': '儲存空間中找不到這本書的內文。',
  'Only the person who uploaded a file can download it.': '只有上傳者可以下載原始檔案。',
  'No original file was kept for this book.': '這本書沒有保留原始檔案。',
  'Only the owner can change this book.': '只有擁有者可以修改這本書。',
  'Pick a book from the search results first.': '請先從搜尋結果選一本書。',
  'Project Gutenberg has no plain-text edition of this book.': '古騰堡計畫沒有這本書的純文字版本。',
  'Pick an article first.': '請先選擇一篇條目。',
  'Wikipedia has no article with that title.': '維基百科沒有這個標題的條目。',
  'That result could not be saved.': '無法儲存這筆測驗結果。',
  'Select one word or a short phrase to look up.': '請選取一個單字或簡短片語再查詢。',
  'That word could not be saved.': '無法儲存這個單字。',
  'That word is no longer on your list.': '這個單字已不在你的單字表中。',
  'That highlight could not be saved.': '無法儲存這筆畫線。',
  'This address only accepts WebSocket connections.': '這個網址只接受 WebSocket 連線。',
  'No such endpoint.': '找不到此 API 路徑。',
  'No readable text was found in that file.': '檔案中找不到可讀的文字。',
  'That book has more chapters than this library accepts.': '這本書的章節數超過書庫上限。',
  'A chapter title in that book is malformed.': '這本書有章節標題格式錯誤。',
  'A chapter in that book is empty.': '這本書有空白章節。',
  'That book has more paragraphs than this library accepts.': '這本書的段落數超過書庫上限。',
  'A paragraph in that book is malformed.': '這本書有段落格式錯誤。',
  'This file is larger than 50 MB, which is more than a text-only book needs.': '檔案超過 50 MB，無法匯入。',
  'This file took too long to read, so the import was stopped.': '讀取檔案逾時，已停止匯入。',
  'This file could not be read as a book.': '無法將此檔案讀取為書籍。',
  'Paste some text first.': '請先貼上文字。',
  'This EPUB has too many files inside to be a book.': '這個 EPUB 內含的檔案數超過上限。',
  'This EPUB unpacks to more text than any book contains, so it was not opened.': '這個 EPUB 解壓縮後的文字超過上限，已停止讀取。',
  'This file is not a valid EPUB. If it came from a store, it may be DRM-protected.': '這不是有效的 EPUB 檔案。如果檔案購自商店，可能有 DRM 保護。',
  'This EPUB is DRM-protected. Only DRM-free files can be imported.': '這個 EPUB 有 DRM 保護。僅能匯入沒有 DRM 的檔案。',
  'This EPUB is missing its table of contents file, so it cannot be read.': '這個 EPUB 缺少目錄檔，無法讀取。',
  'No readable text was found in this EPUB. It may contain only images.': '這個 EPUB 中找不到可讀的文字，可能只有圖片。',
}

type Values = Record<string, string | number>

export function translate(locale: Locale, text: string, values?: Values): string {
  const hasTranslation = locale === 'zh-TW' && Object.hasOwn(ZH, text)
  if (locale === 'zh-TW' && !hasTranslation) {
    // These API errors carry a value in the existing English response.
    const status = /^The server answered (\d+)\.$/.exec(text)
    if (status) return translate(locale, 'The server answered {status}.', { status: status[1] })
    const upstream = /^([\w.-]+) did not answer\. Try again in a moment\.$/.exec(text)
    if (upstream) return translate(locale, '{host} did not answer. Try again in a moment.', { host: upstream[1] })
  }
  const message = hasTranslation ? ZH[text] : text
  return values ? message.replace(/\{(\w+)\}/g, (placeholder, key) => Object.hasOwn(values, key) ? String(values[key]) : placeholder) : message
}

export function useT() {
  const locale = useSettings((s) => s.locale)
  return useCallback((text: string, values?: Values) => translate(locale, text, values), [locale])
}

export function makeFormats(locale: Locale) {
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'always' })
  const duration = (unit: 'hour' | 'minute' | 'second', maximumFractionDigits = 0) =>
    new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits }).format
  const hours = duration('hour', 1)
  const minutes = duration('minute')
  const seconds = duration('second')
  return {
    number: new Intl.NumberFormat(locale).format,
    compact: new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format,
    percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format,
    day: (isoDay: string) => day.format(new Date(`${isoDay}T00:00:00Z`)),
    language: new Intl.DisplayNames(locale, { type: 'language' }),
    duration: (ms: number) => ms >= 3600000 ? hours(ms / 3600000) : ms >= 60000 ? minutes(ms / 60000) : seconds(ms / 1000),
    until: (ms: number) => {
      if (ms >= 86400000) return relative.format(Math.round(ms / 86400000), 'day')
      if (ms >= 3600000) return relative.format(Math.round(ms / 3600000), 'hour')
      return relative.format(Math.max(1, Math.round(ms / 60000)), 'minute')
    },
  }
}

export function useFormats() {
  const locale = useSettings((s) => s.locale)
  return useMemo(() => makeFormats(locale), [locale])
}
