#!/usr/bin/env python3
"""
Windows 免安装绿色版打包脚本 - 勾勾清单 (Tauri 2 + React + SQLite)
通过 cargo-xwin 在 macOS 上交叉编译生成 x86_64 Windows 原生可执行程序与打包 ZIP。
"""

import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
SRC_TAURI = ROOT_DIR / "src-tauri"
DIST_RELEASE = ROOT_DIR / "dist_release"
VERSION = "1.0.0"
APP_NAME = "勾勾清单"
APP_BIN_NAME = "lanqiu-today-task"

README_TEXT = f"""==================================================
勾勾清单 (Windows 桌面组件 v{VERSION})
==================================================

【使用说明】
1. 请先右键选择【全部解压缩】或【解压到当前文件夹】。
2. 双击文件夹内的【勾勾清单.exe】即可在桌面启动组件。
   - 纯本地离线运行，无需登录注册。
   - 所有任务数据保存在本机 SQLite 数据库（也可在软件目录新建 data 文件夹实现绿色便携存储）。
3. 桌面组件快捷操作：
   - 拖动顶部标题栏：自由调整桌面位置（点击锁头按钮可锁定防误触）。
   - 顶栏【贴底 / 普通 / 置顶】：一键切换桌面贴合模式或悬浮置顶。
   - 顶栏【收起】：折叠成单行胶囊条，双击标题栏也可展开/收起。
   - 任务卡片左侧手柄：按住拖拽可调整同级排序，或直接跨红/橙/蓝分组改变优先级。
   - 快捷录入：输入 `!1 内容`（高优）、`!2 内容`（中优）、`!3 内容`（低优）回车直接创建。
   - 跨天顺延：支持开启「昨日未完成自动顺延至今日」，或在历史视图中一键顺延。

【运行环境说明】
- 适用于 Windows 10 / Windows 11 (64位)，依赖系统自带 Microsoft Edge WebView2 运行时。
- 若 Windows 安全中心弹出提醒，点击【更多信息】→【仍要运行】即可。
==================================================
"""


def run_cmd(cmd, cwd=ROOT_DIR):
    print(f"--> {' '.join(str(c) for c in cmd)}")
    res = subprocess.run(cmd, cwd=str(cwd))
    if res.returncode != 0:
        raise RuntimeError(f"Command failed with code {res.returncode}")


def main():
    print(f"=== 开始构建 {APP_NAME} Windows v{VERSION} ===")

    print("\n[1/4] 构建前端静态资源 (bun run build)...")
    run_cmd(["bun", "run", "build"])

    print("\n[2/4] 交叉编译 Windows MSVC 原生可执行文件 (cargo-xwin)...")
    run_cmd(
        [
            "cargo",
            "xwin",
            "build",
            "--target",
            "x86_64-pc-windows-msvc",
            "--release",
            "--features",
            "custom-protocol",
        ],
        cwd=SRC_TAURI,
    )

    src_exe = (
        SRC_TAURI
        / "target"
        / "x86_64-pc-windows-msvc"
        / "release"
        / f"{APP_BIN_NAME}.exe"
    )
    if not src_exe.exists():
        raise FileNotFoundError(f"未找到编译产物: {src_exe}")

    exe_bytes = src_exe.read_bytes()
    js_assets = list((ROOT_DIR / "dist" / "assets").glob("index-*.js"))
    if not js_assets or js_assets[0].name.encode("utf-8") not in exe_bytes:
        raise RuntimeError("未检测到内嵌前端 JS 资源，custom-protocol 可能未生效！")

    print("\n[3/4] 组装 Windows 免安装绿色目录...")
    stage_dir = DIST_RELEASE / f"{APP_NAME}_v{VERSION}_Windows免安装版"
    if stage_dir.exists():
        shutil.rmtree(stage_dir)
    stage_dir.mkdir(parents=True, exist_ok=True)

    target_exe = stage_dir / "勾勾清单.exe"
    shutil.copy2(src_exe, target_exe)

    # 预置 data 目录以便用户直接绿色便携使用（不写系统盘 AppData 也能直接存在同目录）
    (stage_dir / "data").mkdir(exist_ok=True)
    (stage_dir / "使用说明.txt").write_text(README_TEXT, encoding="utf-8")

    print("\n[4/4] 打包为 ZIP 发行包...")
    zip_path = DIST_RELEASE / f"{APP_NAME}_v{VERSION}_Windows_x64.zip"
    if zip_path.exists():
        zip_path.unlink()

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for file_path in stage_dir.rglob("*"):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(DIST_RELEASE))
        # 保留空 data 目录结构
        data_dir_info = zipfile.ZipInfo(f"{stage_dir.name}/data/")
        zf.writestr(data_dir_info, "")

    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"\n构建完成！产物路径: {zip_path} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"\n构建失败: {exc}", file=sys.stderr)
        sys.exit(1)
