import { useCallback } from 'react'
import { useSettings } from './settings'

// English is the key. A missing translation falls back to English rather than breaking.
const ZH: Record<string, string> = {
  Shelf: '書架', 'Add a book': '加入書籍', Progress: '進度', People: '同好', Settings: '設定', Main: '主選單',
  'Sign in to open your shelf': '登入後開啟你的書架', 'This library is private. Sign in with an email address on its guest list.': '這是私人書庫，請用許可名單上的 Email 登入。', 'Sign in': '登入',
  'Nothing at this address': '這個網址沒有東西', 'Back to your shelf': '回到書架',
  'Unknown author': '作者不詳', 'shared by': '分享者', 'Typed so far': '已打字進度', Finished: '已完成', 'Not started': '尚未開始', characters: '字元',
  'You were typing': '上次打到', Chapter: '章節', 'Keep typing': '繼續打字', 'Your shelf': '你的書架',
  'Your shelf is empty. Bring an EPUB or a text file, or pick a classic from Project Gutenberg.': '書架還是空的。匯入 EPUB 或文字檔，或從古騰堡計畫挑一本經典。',
  'Options for': '選項：', 'Stop sharing': '停止分享', 'Share with everyone here': '分享給這裡的所有人', 'Download original file': '下載原始檔案',
  'Remove this book, its file, and your progress in it? This cannot be undone.': '要移除這本書、它的檔案和你的進度嗎？此動作無法復原。',
  'Take this book off your shelf? Your progress in it will be removed.': '要把這本書從書架拿掉嗎？你在這本書的進度會被移除。', 'Remove book': '移除書籍', 'Take off my shelf': '從我的書架拿掉',
  File: '檔案', 'Pasted text': '貼上文字', 'Project Gutenberg': '古騰堡計畫', Wikipedia: '維基百科', 'Shared shelf': '共享書架',
  Importing: '匯入中', 'Start typing': '開始打字', 'Drop EPUB or TXT files here': '把 EPUB 或 TXT 檔案拖到這裡', 'Choose files': '選擇檔案',
  'Keep the original file in my storage so I can download it later': '把原始檔案留在我的儲存空間，之後可以下載', 'Files are read in your browser. Only DRM-free books can be imported.': '檔案在你的瀏覽器中解析。只能匯入沒有 DRM 的書。',
  Title: '標題', Text: '內文', 'Add to shelf': '加入書架', 'Title or author': '書名或作者', 'Search Project Gutenberg': '搜尋古騰堡計畫', Search: '搜尋',
  'More than 70,000 public-domain books. Leave the box empty to see the most downloaded.': '超過七萬本公版書。留空可看下載次數最多的書。', Searching: '搜尋中',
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
  'Your data': '你的資料', 'Everything lives in your own Cloudflare account: text and files in R2, the rest in D1. Nothing is sent anywhere else.': '所有資料都在你自己的 Cloudflare 帳號裡：文字和檔案在 R2，其餘在 D1，不會傳到其他地方。',
  'Download everything as JSON': '下載全部資料 (JSON)', 'Delete my account and data': '刪除我的帳號與資料',
  'All time': '全部時間', 'Last 7 days': '最近 7 天', 'Only people I follow': '只看我追蹤的人',
  'You are the only one here so far. Add someone to the Cloudflare Access guest list and they will appear after their first visit.': '目前只有你。把其他人加進 Cloudflare Access 許可名單，他們第一次造訪後就會出現。',
  you: '你', 'Typing now': '正在打', 'Last typed': '最近在打', 'Has not started a book': '還沒開始打書', Following: '追蹤中', Follow: '追蹤',
  'Adding things up': '統計中', 'Nothing to show yet. Type a few paragraphs and your speed, accuracy and weak letter pairs will appear here.': '還沒有資料。打幾段之後，速度、正確率和較弱的字母組合會顯示在這裡。',
  'Average speed': '平均速度', 'Best session': '最佳單次', Characters: '字元數', 'Day streak': '連續天數', Level: '等級', 'to the next level': '升到下一級',
  'The past year': '過去一年', 'Characters typed each day over the past year': '過去一年每天輸入的字元數', 'Speed by day': '每日速度', 'Speed on each day you typed': '每個打字日的速度',
  'Type on two different days to see a trend.': '在兩個不同的日子打字後，就能看到趨勢。', 'Letter combinations to practise': '需要練習的字母組合', Pairs: '雙字母', Triples: '三字母',
  'Keep typing: a combination needs to come up eight times before it is measured.': '繼續打：一個組合要出現八次才會開始計算。', 'Most often mistyped': '最常打錯', 'No mistakes recorded yet.': '還沒有錯誤紀錄。',
  Slowest: '最慢', of: '共', 'Time in each book': '每本書的時間',
}

export function useT() {
  const locale = useSettings((s) => s.locale)
  return useCallback((text: string) => (locale === 'zh-TW' ? (ZH[text] ?? text) : text), [locale])
}
