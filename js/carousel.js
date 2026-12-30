// 輪播：用 Swiper 播放精選景點，照片滿版；Swiper 沒載入時不顯示這一區，下方的景點列表仍可使用
const AUTOPLAY_DELAY = 5000 // 每個景點停 5 秒
const featuredEl = document.querySelector('#featured')
const featuredSwiperEl = document.querySelector('#featuredSwiper')
const featuredListEl = document.querySelector('#featuredList')
const featuredPlayBtn = document.querySelector('#featuredPlayBtn')
const tripPanelEl = document.querySelector('#dayTripPanel')
const isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const pauseReasons = new Set(['scroll']) // 目前要暫停的原因，全部消失才會自動播放；開頁時還沒捲到輪播
let featuredSwiper = null
let featuredSlides = [] // 依第幾站排列；循環播放時，Swiper 會搬動畫面上的順序

// 大張照片的網址：這些觀光網站把尺寸寫在網址裡，換成大的就好；其他網站沒有大張的，網址不變
function getLargeUrl(url) {
	return url
		.replace('/640x480', '/1920x1080') // 雙北、桃園、台中
		.replace('sizetype=2', 'sizetype=3') // 苗栗
		.replace(/&w=\d+/, '&w=1600') // 日月潭、東北角
}

// 滿版需要大張的照片：先顯示原本的，大張的下載好才換上去；讀不到或很慢時，就維持原本的
function loadPhoto(slide) {
	const img = slide.querySelector('img')
	if (!img || img.dataset.large) return // 已經處理過的不用再下載
	img.dataset.large = 'true'
	img.loading = 'eager' // 不等捲到附近，現在就下載
	const largeUrl = getLargeUrl(img.src)
	if (largeUrl === img.src) return
	const largeImg = new Image()
	largeImg.addEventListener('load', () => {
		img.src = largeUrl
	})
	largeImg.src = largeUrl
}

// 一個景點一張：照片鋪滿，資訊寫在疊在照片上的車票，右邊（手機是下面）的票根放按鈕
function createFeaturedSlide(spot) {
	const slide = createEl('div', 'swiper-slide')
	slide.dataset.type = spot.type
	const photo = createPhotoEl(spot, SPOT_TYPES[spot.type].icon)
	photo.dataset.swiperParallax = '30%' // 照片比車票移動得慢，像車窗外的風景

	const info = createEl('div', 'ticket-info')
	info.append(createTypeEl(spot), createEl('h3', 'ticket-name', spot.name), createPlaceEl(spot), createWeatherEl(spot))
	const stub = createEl('div', 'ticket-stub')
	stub.append(createPlanBtn(spot, 'btn btn-accent'))
	const ticket = createEl('article', 'ticket')
	ticket.append(info, stub)
	const container = createEl('div', 'container')
	container.append(ticket)

	slide.append(photo, container)
	return slide
}

// 換到另一個景點：小火車開到那一站（位置寫在 style.css）；其他站的按鈕看不到，所以也不能用 Tab 鍵選到
function showStop() {
	const { realIndex } = featuredSwiper
	featuredEl.style.setProperty('--stop', realIndex)
	featuredSlides.forEach((slide, index) => {
		slide.inert = index !== realIndex
	})
}

// 準備好目前和下一張的照片；下一張還沒下載好之前，不自動換過去，才不會看到空白
function preparePhotos() {
	if (!featuredSwiper || pauseReasons.has('scroll')) return // 還沒捲到輪播，先不下載
	const { realIndex } = featuredSwiper
	const nextSlide = featuredSlides[(realIndex + 1) % featuredSlides.length]
	loadPhoto(featuredSlides[realIndex])
	loadPhoto(nextSlide)
	const nextImg = nextSlide.querySelector('img')
	setPause('photo', nextImg !== null && !nextImg.complete)
}

// 內容換了就重新建立輪播，從第一站開始，「第幾個」的朗讀文字也才會正確
function renderFeatured(list) {
	const canShow = Boolean(window.Swiper) && list.length > 0
	featuredEl.classList.toggle('d-none', !canShow)
	if (!canShow) return

	featuredSwiper?.destroy()
	featuredSwiper = null // 新的建立好之前，updateAutoplay 才不會用到已經拆掉的輪播
	featuredSlides = list.map(createFeaturedSlide)
	featuredListEl.replaceChildren(...featuredSlides)
	featuredEl.style.setProperty('--stops', list.length)
	featuredSwiper = new Swiper(featuredSwiperEl, {
		loop: true, // 最後一張的下一張是第一張
		speed: isMotionReduced ? 0 : 800,
		parallax: true,
		autoplay: { enabled: false, delay: AUTOPLAY_DELAY }, // 什麼時候開始播，由 updateAutoplay 決定
		navigation: { prevEl: '#featuredPrevBtn', nextEl: '#featuredNextBtn' },
		a11y: {
			prevSlideMessage: '上一個精選景點',
			nextSlideMessage: '下一個精選景點',
			slideLabelMessage: '第 {{index}} 個，共 {{slidesLength}} 個',
			wrapperLiveRegion: false, // 天氣更新時不要整區重念一次
		},
	})
	featuredSwiper.on('realIndexChange', () => {
		showStop()
		preparePhotos()
	})
	showStop()
	preparePhotos()
}

// 記下或取消一個暫停的原因。原因分開記，按了暫停之後，滑鼠移進移出也不會又開始播
function setPause(reason, isPaused) {
	if (isPaused) pauseReasons.add(reason)
	else pauseReasons.delete(reason)
	updateAutoplay()
}

function updateAutoplay() {
	if (!featuredSwiper) return
	const canPlay = pauseReasons.size === 0
	if (canPlay === featuredSwiper.autoplay.running) return // 狀態沒變就不動，才不會重新計時
	if (canPlay) featuredSwiper.autoplay.start()
	else featuredSwiper.autoplay.stop()
}

function updatePlayBtn() {
	const isPaused = pauseReasons.has('button')
	featuredPlayBtn.setAttribute('aria-label', isPaused ? '開始自動播放' : '暫停自動播放')
	featuredPlayBtn.replaceChildren(createIcon(isPaused ? 'bi-play-fill' : 'bi-pause-fill'))
}

featuredPlayBtn.addEventListener('click', () => {
	setPause('button', !pauseReasons.has('button'))
	updatePlayBtn()
})

// 照片下載成功或失敗後，再檢查一次；load 和 error 不會往外層傳，第三個參數寫 true 才收得到
featuredListEl.addEventListener('load', preparePhotos, true)
featuredListEl.addEventListener('error', preparePhotos, true)

// 滑鼠移到車票上，代表正在看或準備按按鈕，先不要換走。照片是滿版的，滑鼠常常會停在上面，所以不算
featuredListEl.addEventListener('pointerover', (e) => setPause('mouse', e.pointerType === 'mouse' && e.target.closest('.ticket') !== null))
featuredListEl.addEventListener('pointerleave', () => setPause('mouse', false))

// 用鍵盤操作時也先停下來；播放按鈕例外，不然按了播放也不會動
featuredEl.addEventListener('focusin', (e) => setPause('keyboard', e.target !== featuredPlayBtn && e.target.matches(':focus-visible')))
featuredEl.addEventListener('focusout', () => setPause('keyboard', false))

// 一日遊面板打開時停在原本的景點，關閉後才找得到剛才按的按鈕
tripPanelEl.addEventListener('show.bs.offcanvas', () => setPause('panel', true))
tripPanelEl.addEventListener('hidden.bs.offcanvas', () => setPause('panel', false))

// 看不到輪播時不用播，也不會一直下載照片：捲到其他地方，或切換到別的分頁
const featuredObserver = new IntersectionObserver((entries) => {
	setPause('scroll', !entries.at(-1).isIntersecting)
	preparePhotos()
}, { threshold: 0.5 }) // 看得到一半以上才算
featuredObserver.observe(featuredSwiperEl)
document.addEventListener('visibilitychange', () => setPause('tab', document.hidden))

// 使用者在系統設定「減少動態效果」時，不會自己開始播，但還是可以按播放
if (isMotionReduced) pauseReasons.add('button')
updatePlayBtn()
