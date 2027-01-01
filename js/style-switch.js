// 更換風格（二）：頁籤和首屏。放在首屏範本的後面，畫面出現前就先換好
const styleTabsEl = document.querySelector('#styleTabs')
const styleStatusEl = document.querySelector('#styleStatus')
const planFormEl = document.querySelector('#planForm')
const heroes = { [DEFAULT_STYLE]: document.querySelector('.hero') } // 用過的首屏留著，換回來時直接放回去
let currentStyle = DEFAULT_STYLE // 畫面上是哪一種；HTML 裡原本寫的是水彩車票
let wantedStyle = savedStyle // 最後按的是哪一種；連按好幾個時，只換最後一個
let drawnSpot = null // 最近一次抽到的景點，還沒抽過是 null

// 各風格自己的動作寫在 js/styles 裡，時間到了就執行，沒寫的風格不會有動作
// listed：景點列表更新了；featured：精選輪播換了景點
// drawing：抽籤時每換一個景點名稱；decided：名稱停下來了；drawn：抽到了，會拿到那個景點
const styleEffects = {}

// 把動作的結果傳回去，main.js 才能用 await 等它做完
function runEffect(moment, value) {
	return styleEffects[currentStyle]?.[moment]?.(value)
}

// 選到的頁籤打勾；手機放不下全部的頁籤，所以把選到的捲到中間
function updateStyleTabs(id) {
	for (const tab of styleTabsEl.children) {
		const isChosen = tab.dataset.style === id
		tab.setAttribute('aria-pressed', isChosen)
		if (isChosen) styleTabsEl.scrollLeft = tab.offsetLeft - (styleTabsEl.clientWidth - tab.offsetWidth) / 2
	}
}

// 換首屏：每種風格的排版寫在自己的 <template>。表單只有一份，搬到新首屏的 .form-place 裡，填好的內容才會留著
function showHero(id) {
	if (id === currentStyle) return
	heroes[id] ??= document.querySelector(`#hero-${id}`).content.firstElementChild
	heroes[id].querySelector('.form-place').append(planFormEl)
	heroes[currentStyle].replaceWith(heroes[id])
	currentStyle = id
}

function saveStyle(id) {
	try {
		localStorage.setItem(STYLE_KEY, id)
	} catch (err) {
		console.error(err) // 存不進去也沒關係，只是下次打開會回到水彩車票
	}
}

// 使用者有沒有在系統設定「減少動態效果」：換風格、抽籤、戳章、輪播和馬賽克都用這一個判斷
// 寫成函式，用到的時候才看當下的設定。放在這個檔案，是因為網路慢時，其他程式還沒載入就可以換風格
function isMotionReduced() {
	return matchMedia('(prefers-reduced-motion: reduce)').matches
}

// 換風格：第一次用到的樣式表要先下載，讀到了再換，畫面才不會亂掉
async function changeStyle(id) {
	wantedStyle = id
	updateStyleTabs(id) // 頁籤先換，按下去馬上有反應
	styleStatusEl.textContent = ''
	if (id === currentStyle) return // 按的就是現在這種，或是下載到一半又按回來
	try {
		await loadStyle(id)
	} catch (err) {
		console.error(err)
		if (wantedStyle !== id) return // 下載時已經改按別的風格
		wantedStyle = currentStyle
		updateStyleTabs(currentStyle)
		styleStatusEl.textContent = '這個風格暫時讀不到，請檢查網路後再按一次。'
		return
	}
	const swap = () => {
		if (wantedStyle !== id) return // 又改按別的了
		applyStyle(id)
		showHero(id)
		runEffect('featured') // 在別的風格換過日期或地區，新的首屏也要跟著換
		if (drawnSpot) runEffect('drawn', drawnSpot) // 在別的風格抽到的，新的首屏也要顯示
		saveStyle(id)
	}
	// 新的樣子從頁籤下面往下拉開（動畫寫在 style.css）；瀏覽器不支援，或使用者設定「減少動態效果」時，直接換
	if (document.startViewTransition && !isMotionReduced()) {
		document.startViewTransition(swap).ready.catch(() => {}) // 動畫還沒播完又換風格時，舊的動畫會中斷，不用處理
	} else {
		swap()
	}
}

styleTabsEl.addEventListener('click', (e) => {
	const tab = e.target.closest('.style-tab')
	if (tab) changeStyle(tab.dataset.style)
})

updateStyleTabs(savedStyle)
showHero(savedStyle)
firstLoad.catch(() => changeStyle(DEFAULT_STYLE)) // 上次選的風格讀不到時，換回水彩車票
