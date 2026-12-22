// 入口：負責開頁流程與按鈕事件（最後載入）
const PAGE_SIZE = 12
const keywordInput = document.querySelector('#keywordInput')
const regionSelect = document.querySelector('#regionSelect')
const typeSelect = document.querySelector('#typeSelect')
let spots = []
let visibleCount = PAGE_SIZE
let dayTrip = [] // 目前排好的一日遊，dayTrip[0] 是第一站

function getTravelMode() {
	return document.querySelector('[name="travelMode"]:checked').value
}

// 統一寫法：英文轉小寫、「臺」換成「台」，比對時就不受寫法影響
function normalizeText(text) {
	return text.trim().toLowerCase().replaceAll('臺', '台')
}

// 篩選：三個條件都符合才留下，沒填的條件視為不限
function getFilteredSpots() {
	const region = regionSelect.value
	const type = typeSelect.value
	// 用空格分開的關鍵字要全部符合，例如「台中 公園」
	const words = normalizeText(keywordInput.value).split(/\s+/)

	return spots.filter((spot) => {
		if (region && spot.region !== region) return false
		if (type && spot.type !== type) return false
		const text = normalizeText(`${spot.name} ${spot.city}${spot.town}`)
		return words.every((word) => text.includes(word))
	})
}

function updateSpots() {
	renderSpots(getFilteredSpots(), visibleCount, getTravelMode())
}

// 條件改變時，從前 12 個重新顯示；資料還沒讀到時先不動作
function applyFilters() {
	visibleCount = PAGE_SIZE
	if (spots.length > 0) updateSpots()
}

// 開頁：先顯示載入中，成功就產生卡片，失敗就顯示錯誤提示
async function init() {
	showLoading()
	try {
		spots = await getSpots()
		updateSpots()
	} catch (err) {
		console.error(err)
		showError()
	}
}

// 關鍵字：注音還在選字時先不搜尋，選完字（compositionend）才搜尋
keywordInput.addEventListener('input', (e) => {
	if (!e.isComposing) applyFilters()
})
keywordInput.addEventListener('compositionend', applyFilters)

regionSelect.addEventListener('change', applyFilters)
typeSelect.addEventListener('change', applyFilters)

// 清除條件：關鍵字、地區、類型一起還原
document.querySelector('#clearFiltersBtn').addEventListener('click', () => {
	keywordInput.value = ''
	regionSelect.value = ''
	typeSelect.value = ''
	applyFilters()
})

// 載入更多：每次多顯示 12 個，並把焦點移到第一張新卡片，方便鍵盤操作
loadMoreBtn.addEventListener('click', () => {
	const firstNewIndex = visibleCount
	visibleCount += PAGE_SIZE
	updateSpots()
	spotListEl.children[firstNewIndex]?.querySelector('button').focus({ preventScroll: true })
})

// 切換交通方式：重新產生卡片，讓「怎麼去」換成對應的路線
document.querySelectorAll('[name="travelMode"]').forEach((input) => {
	input.addEventListener('change', () => {
		if (spots.length > 0) updateSpots()
	})
})

// 更新一日遊，並重新產生面板
function updateDayTrip(stops) {
	dayTrip = stops
	const canAdd = dayTrip.length < MAX_STOPS && getCandidates(dayTrip, spots).length > 0
	renderDayTrip(dayTrip, canAdd)
}

// 換一個、加一站：更新後把焦點移到新的那一站，方便鍵盤操作
function showNewStop(stops) {
	const newIndex = stops.findIndex((stop) => !dayTrip.includes(stop))
	if (newIndex === -1) {
		showDayTripMessage('附近沒有其他合適的景點可以換了。')
		return
	}
	updateDayTrip(stops)
	dayTripListEl.children[newIndex].querySelector('button').focus()
}

// 排一日遊：卡片是動態產生的，所以監聽外層（事件委派）
spotListEl.addEventListener('click', (e) => {
	const btn = e.target.closest('[data-action="plan"]')
	if (!btn) return
	const first = spots.find((spot) => spot.id === btn.dataset.id)
	updateDayTrip(planDayTrip(first, spots))
	document.querySelector('#dayTripBody').scrollTop = 0
})

// 面板裡的「換一個」和「刪除」
dayTripListEl.addEventListener('click', (e) => {
	const btn = e.target.closest('[data-action]')
	if (!btn) return
	const index = Number(btn.dataset.index)
	if (btn.dataset.action === 'swap') {
		showNewStop(swapStop(dayTrip, index, spots))
	} else {
		updateDayTrip(dayTrip.filter((stop, i) => i !== index))
		addStopBtn.focus()
	}
})

addStopBtn.addEventListener('click', () => showNewStop(addStop(dayTrip, spots)))

// 重新載入按鈕是動態產生的，所以監聽外層（事件委派）
spotStatusEl.addEventListener('click', (e) => {
	if (e.target.closest('[data-action="retry"]')) init()
})

init()
