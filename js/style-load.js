// 更換風格（一）：下載和套用樣式表。放在 <head>，畫面出現前就先處理上次選的風格
const STYLE_KEY = 'style' // 選的風格存在 localStorage 的名稱
const DEFAULT_STYLE = 'ticket' // 水彩車票：style.css 就是它的樣子，沒有另外的樣式表
const styleLinks = [...document.querySelectorAll('link[data-style]')] // 其他風格，一種一張樣式表
const styleLoads = {} // 每種風格的下載進度；連按兩次時等同一次下載，不會重複

function getStyleLink(id) {
	return styleLinks.find((link) => link.dataset.style === id)
}

// 上次選的風格；沒選過、名稱不對，或瀏覽器不給讀時，用水彩車票
function getSavedStyle() {
	try {
		const id = localStorage.getItem(STYLE_KEY)
		return getStyleLink(id) ? id : DEFAULT_STYLE
	} catch (err) {
		console.error(err)
		return DEFAULT_STYLE
	}
}

// 套用：只有選到的樣式表有效，其他的關掉（下載過的留著，下次換回來不用等）
function applyStyle(id) {
	document.documentElement.dataset.currentStyle = id // style.css 用它判斷現在是不是水彩車票
	for (const link of styleLinks) {
		const media = link.dataset.style === id ? 'all' : 'not all'
		if (link.sheet) {
			link.sheet.media.mediaText = media // 讀到的樣式表直接改；如果改 <link>，Safari 會重新處理一次，畫面會閃一下
		} else {
			link.media = media // 還沒下載的，先寫在 <link> 上，讀到時就會照著做
		}
	}
}

// 樣式表有沒有讀到：只有裡面的 Google 字型讀不到時，也會觸發 error，但樣式其實可以用，所以直接看有沒有內容
function hasRules(link) {
	try {
		return link.sheet.cssRules.length > 0
	} catch {
		return false // 整張都沒讀到時，瀏覽器不讓程式看內容
	}
}

// 下載：HTML 裡的樣式表都寫了 disabled，所以不會先下載，第一次用到時才拿掉
async function loadStyle(id) {
	const link = getStyleLink(id)
	if (link?.disabled) {
		styleLoads[id] = new Promise((resolve, reject) => {
			const finish = () => {
				if (hasRules(link)) {
					resolve()
					return
				}
				link.disabled = true // 關回去，下次按才會重新下載
				reject(new Error(`讀不到 ${link.href}`))
			}
			link.onload = finish
			link.onerror = finish
			link.disabled = false
		})
	}
	return styleLoads[id] // 水彩車票不用下載，這裡是 undefined，等於馬上就好
}

// 上次選的風格讀到之前，先不顯示畫面，才不會閃過沒排好的樣子；讀不到時也要顯示，由 style-switch.js 換回水彩車票
const savedStyle = getSavedStyle()
applyStyle(savedStyle)
document.documentElement.style.visibility = 'hidden'
const firstLoad = loadStyle(savedStyle).finally(() => {
	document.documentElement.style.visibility = ''
})
