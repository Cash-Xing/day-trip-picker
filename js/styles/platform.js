// 月台站牌：抽籤時，站牌右下角的「下一站」跟著按鈕一起換名字
function updateSign(name) {
	document.querySelector('.sign-next').textContent = name
}

styleEffects.platform = {
	drawing: updateSign,
	drawn: (spot) => updateSign(spot.name), // 關閉動畫時沒有 drawing，所以抽到時也要換
}
