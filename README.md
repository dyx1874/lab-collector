# 化验指标采集 PWA

> 安卓手机拍照识别化验单，自动导出 Excel 表格——专为临床研究设计。

## 使用方式

手机 Chrome 打开：**https://dyx1874.github.io/lab-collector/**

首次访问后，Chrome 菜单 →「添加到主屏幕」即可像原生 App 一样使用，支持离线。

## 工作流程

```
填患者名 + 日期 → 拍照 → OCR 识别 → 追加拍照(可选多次) → 审核修正 → 保存 → 导出 Excel
```

### 1. 录入患者信息
手动填写患者姓名、性别、年龄、日期。之后该患者的所有拍照都汇入同一记录。

### 2. 拍照识别
拍摄化验单 → 自动裁剪 + 对比度增强 → Tesseract.js 本地 OCR（中英文混合识别）→ 提取指标名、数值、单位、参考范围。

### 3. 追加拍照
同一患者同一天可能有血常规、生化、免疫等多张化验单，点击「追加拍照」逐张拍摄，所有指标合并为一行。

### 4. 审核修正
- 表格形式展示所有识别结果
- 低置信度条目黄色高亮提示
- 支持手动修改、删除、添加行
- 异常标记自动判断（↑↓）

### 5. 导出 Excel（宽格式）

| 患者姓名 | 性别 | 年龄 | 样本编号 | 检验类别 | 检验日期 | ALT(U/L) | Cr(μmol/L) | HGB(g/L) | WBC(10^9/L) | ... |
|---------|------|------|---------|---------|---------|----------|------------|----------|-------------|-----|

- 每个患者同一天合并为一行
- 同患者相邻排列
- 纯数值无异常符号，可直接用于 SPSS/R 统计分析
- 单位嵌入表头

## 技术实现

| 层面 | 技术 | 说明 |
|------|------|------|
| 应用框架 | PWA | Manifest + Service Worker，可安装到桌面，离线可用 |
| OCR 引擎 | Tesseract.js v5 | chi_sim + eng 双语言包，纯浏览器本地识别 |
| 图像处理 | Canvas API | 灰度化、直方图拉伸、锐化 |
| 数据解析 | 多策略正则 | 表格解析 → 键值对解析 → 逐行回退 |
| 数据存储 | IndexedDB (Dexie.js) | 结构化数据 + 压缩照片，纯本地 |
| Excel 导出 | SheetJS | 前端生成 .xlsx 文件并下载 |
| 部署 | GitHub Pages | 免费 HTTPS，永久在线 |

## 数据隐私

所有处理均在手机本地完成：OCR 识别、数据存储、Excel 生成均不经过任何服务器。化验单照片压缩后存于浏览器 IndexedDB，不会上传。

## 文件结构

```
lab-collector/
├── index.html          # 主页面（5个功能屏）
├── manifest.json       # PWA 配置
├── sw.js               # Service Worker 离线缓存
├── css/style.css       # 移动端 UI
├── js/
│   ├── app.js          # 主控制器、导航、追加模式
│   ├── camera.js       # 摄像头/相册采集
│   ├── preprocess.js   # 图像预处理（灰度、增强）
│   ├── ocr.js          # Tesseract.js 封装
│   ├── parser.js       # 结构化解析引擎 + 指标字典
│   ├── review.js       # 审核编辑 UI
│   ├── export.js       # 宽格式 Excel 导出
│   └── storage.js      # IndexedDB 存储层
└── assets/icons/       # PWA 图标
```

## 常见化验指标字典（部分）

**血常规**: WBC, RBC, HGB, PLT, HCT, MCV, MCH, MCHC, RDW, NEUT%, LYMPH%, MONO%, EO%, BASO%

**肝功能**: ALT, AST, TBIL, DBIL, IBIL, TP, ALB, GGT, ALP

**肾功能**: Cr, Urea, UA, CysC

**血脂**: TC, TG, HDL-C, LDL-C

**血糖**: GLU, HbA1c

**电解质**: K, Na, Cl, Ca, Mg, P

**甲状腺**: TSH, T3, T4, FT3, FT4

**肿瘤标志物**: AFP, CEA, CA19-9, CA125, CA15-3, PSA

**乙肝**: HBsAg, HBsAb, HBeAg, HBeAb, HBcAb

**尿常规**: PRO, GLU, BLD, KET, LEU, SG, pH

---

*2026-05-13 创建*
