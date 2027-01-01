# 测试报告 PartyForge v1.0.0（2027-01-02）
- node核心测试：10991项断言全过（含600轮fuzz：时间/座位/可开场不变量、凑局组合不超缺人且求和一致、房间冲突对真实重叠；初版一处收入上界断言口径错误已修正后全过）
- 语法检查 app.js/core.js 通过；DOM契约无缺失id；密钥扫描无命中；零外链（除GitHub页脚）
- 本地HTTP 8资源全200；线上Pages构建后 index/styles/app/core/manifest/sw/icon/preview 全200，标题正确；Star0/Fork0实查，Topics 8
- 未验证：无无头浏览器，未做多宽度真实截图/真机触控/剪贴板与下载点击/PWA安装/Lighthouse（扣分）
