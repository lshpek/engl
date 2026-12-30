# Colab GPU (colab-mcp)

MCP-мостик от DSH к Google Colab через официальный сервер
[`googlecolab/colab-mcp`](https://github.com/googlecolab/colab-mcp) от Google.

## Что умеет

- `mcp__colab__open_colab_browser_connection` — открывает вкладку Colab и подключает её к локальному MCP-серверу.
- После подключения появляются проксируемые инструменты ноутбука Colab: `add_code_cell`,
  `run_code_cell`, `get_cells` и другие — выполнение кода на выданном GPU
  (T4 / L4 / A100, в зависимости от подписки и наличия).
- Для тяжёлых задач: обучение моделей, QLoRA, Whisper, Blender-рендер и любые
  GPU-расчёты — код пишется и запускается агентом из этой сессии.

## Установка сервера (один раз)

```powershell
py -3.13 -m pip install --user uv
uv tool install --force "git+https://github.com/googlecolab/colab-mcp"
```

`uv` кладёт `colab-mcp.exe` в `%USERPROFILE%\.local\bin`.

## Использование

1. Убедитесь, что вы вошли в Google с подпиской Google AI Pro в браузере на этом ПК.
2. Позовите инструмент `mcp__colab__open_colab_browser_connection` — откроется вкладка
   Colab с токеном; подтвердите подключение.
3. Откройте/создайте ноутбук, выберите **Runtime → Change runtime type → NVIDIA L4**
   (или A100), затем агент запускает код через `run_code_cell`.

## Важно

- Мост работает через **браузерную сессию Colab на этом компьютере**; токен/порт
  локального WebSocket-сервера выдаёт сам colab-mcp.
- Каждый запуск GPU-рантайма расходует compute units вашей подписки.
- При закрытии браузера или MCP-процесса подключение теряется — повторите шаг 2.
- Сервер зависит от `uv tool install`; если пакет не установлен, инструмент не появится.

## Проверено на этом аккаунте (2026-12-27)

- После `open_colab_browser_connection` Colab открывает `scratchpad` (пустой ноутбук).
- Сначала выдан **CPU-рантайм** (2 ядра, 12.7 ГБ RAM, `nvidia-smi` нет, torch+cpu).
- В меню **Среда выполнения → Сменить среду выполнения → Аппаратный ускоритель**
  доступны только **ЦП** и **Графический процессор T4**; H100, G4, A100, L4 — серые
  (нужен переход на Google AI Ultra). Значит, на этом аккаунте сейчас реально
  доступен только **Tesla T4 (15 ГБ VRAM, compute capability 7.5)**.
- После выбора T4 и Save среда перезапустилась: `torch 2.14.1+cu130`, `cuda available: True`,
  `Tesla T4`, VRAM 14.6 ГБ, matmul 4096×4096 ×20 за 0.71 с.
- Этот MCP-сервер **не умеет сам менять тип рантайма** — делать это нужно в UI Colab
  (вкладка открывается инструментом `open_colab_browser_connection`), затем агент
  снова управляет ноутбуком через `run_code_cell`.

## Blender на T4 (headless)

В ячейке Colab:

```python
!wget -q https://download.blender.org/release/Blender4.2/blender-4.2.0-linux-x64.tar.xz
!tar -xf blender-4.2.0-linux-x64.tar.xz
!apt-get -qq install -y libxi6 libxrender1 libxxf86vm1 libxfixes3 libxkbcommon0 libgl1 libsm6
!/content/blender-4.2.0-linux-x64/blender -b -E CYCLES -P scene.py -o //out_ -F PNG -f 1 2>&1 | tail -20
```

В `scene.py`: `scene.render.engine='CYCLES'; scene.cycles.device='GPU'`
(Blender сам выберет CUDA-устройство T4 через Cycles/OptiX-недоступен на T4).
Для Cycles на T4 имеет смысл `scene.cycles.samples = 64` и `use_denoising=True`.
Рендер кадров анимации: `-s 1 -e 30 -a`; готовые файлы складывать в `/content/drive/MyDrive/...`
после `drive.mount('/content/drive')`, иначе они пропадут при отключении среды.

## Полезно знать

- `get_cells` / `update_cell` / `run_code_cell` работают с ячейками scratchpad;
  состояние Python-переменных живёт, пока рантайм подключён.
- Время жизни сессии ограничено квотами; при простое Colab отключает среду.
