// 入口：負責開頁流程與按鈕事件（最後載入）
const PAGE_SIZE = 12
let spots = []
let visibleCount = PAGE_SIZE

function getTravelMode() {
	return document.querySelector('[name="travelMode"]:checked').value
}

function updateSpots() {
	renderSpots(spots, visibleCount, getTravelMode())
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

// 載入更多：每次多顯示 12 個，並把焦點移到第一張新卡片，方便鍵盤操作
loadMoreBtn.addEventListener('click', () => {
	const firstNewIndex = visibleCount
	visibleCount += PAGE_SIZE
	updateSpots()
	spotListEl.children[firstNewIndex]?.querySelector('a').focus({ preventScroll: true })
})

// 切換交通方式：重新產生卡片，讓「怎麼去」換成對應的路線
document.querySelectorAll('[name="travelMode"]').forEach((input) => {
	input.addEventListener('change', () => {
		if (spots.length > 0) updateSpots()
	})
})

// 重新載入按鈕是動態產生的，所以監聽外層（事件委派）
spotStatusEl.addEventListener('click', (e) => {
	if (e.target.closest('[data-action="retry"]')) init()
})

init()
