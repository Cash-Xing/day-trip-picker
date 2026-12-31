// 動畫：只負責裝飾效果，GSAP 沒載入時網站仍可正常使用
function playTitleBrush() {
	if (!window.gsap || !document.querySelector('.title-brush')) return // 其他風格的標題沒有這一筆

	// 使用者在系統設定「減少動態效果」時，不播放動畫
	gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
		// inset(上 右 下 左)：右邊從遮住 100% 變成 0%，看起來就像由左往右畫出來
		gsap.fromTo(
			'.title-brush',
			{ clipPath: 'inset(0% 100% 0% 0%)' },
			{ clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, delay: 0.4, ease: 'power2.inOut' },
		)
	})
}

// 抽籤動畫：按鈕裡的景點名稱輪流出現、越來越慢，停在最後一個（抽到的景點），播完才執行 onDone
// GSAP 沒載入，或使用者設定「減少動態效果」時，不播放動畫，直接執行 onDone
function playDraw(names, onDone) {
	if (!window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches) {
		onDone()
		return
	}
	const textEl = document.querySelector('#drawText')
	const originalText = textEl.textContent
	textEl.classList.add('text-truncate') // 名稱太長就用 … 省略；只在播放時加，平常的「幫我決定」才不會被省略
	const roll = { index: 0 } // GSAP 會把 index 從 0 慢慢加到最後一個
	let shownIndex = -1

	const showName = () => {
		const index = Math.round(roll.index)
		if (index === shownIndex) return
		shownIndex = index
		textEl.textContent = names[index]
		runEffect('drawing', names[index])
		gsap.fromTo(textEl, { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.12, overwrite: true })
	}

	const finish = () => {
		textEl.textContent = originalText
		textEl.classList.remove('text-truncate')
		gsap.set([textEl, '#drawIcon', '#drawBtn'], { clearProps: 'all' })
		onDone()
	}

	gsap.timeline({ onComplete: finish })
		.to(roll, { index: names.length - 1, duration: 1.2, ease: 'power2.out', onUpdate: showName })
		.to('#drawIcon', { rotation: 360, duration: 1.2, ease: 'power2.out' }, 0) // 0 代表和上一個同時開始
		.to('#drawBtn', { scale: 1.04, duration: 0.15, yoyo: true, repeat: 1 }) // 停下來時放大再縮回
		.to({}, { duration: 0.2 }) // 停一下，看清楚抽到哪裡
}

// 蓋戳章：戳章從大縮小「蓋」到票根上，車票被壓得往下震一下
// GSAP 沒載入，或使用者設定「減少動態效果」時，不播放動畫，直接看到蓋好的戳章
function playStamp(stampEl) {
	if (!window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches) return
	const ticket = stampEl.closest('.ticket')
	gsap.timeline()
		.from(stampEl, { scale: 1.5, opacity: 0, duration: 0.2, ease: 'power2.in', clearProps: 'all' })
		.to(ticket, { y: 5, duration: 0.08 })
		.to(ticket, { y: 0, duration: 0.12, clearProps: 'all' }) // clearProps：播完清掉 GSAP 加的 style
}

playTitleBrush()
