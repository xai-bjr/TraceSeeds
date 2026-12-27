# Native application capture

TraceSeed provides two complementary ways to capture native application activity.

## 1. Wrap a command-line application

Use **traceseed_run.py** to launch an application, fingerprint input files before execution, capture expected output files after execution, and record the current account, process ID, executable, exit status and duration.

Example with FFmpeg:

~~~powershell
python .\watcher\traceseed_run.py --manifest ".\trace-history.traceseed.json" --tool "FFmpeg" --input ".\original.mp4" --output ".\preview.mp4" -- ffmpeg -y -i ".\original.mp4" -vf scale=1280:-2 ".\preview.mp4"
~~~

Example with LibreOffice:

~~~powershell
python .\watcher\traceseed_run.py --manifest ".\trace-history.traceseed.json" --tool "LibreOffice" --input ".\report.docx" --output ".\report.pdf" -- soffice --headless --convert-to pdf --outdir . ".\report.docx"
~~~

The runner records:
- Input and output SHA-256 fingerprints.
- The launched executable and process ID.
- The current account name (and UID on systems that expose one).
- Start/end times, elapsed duration, exit code and timeout status.
- A hash of the full command line and the number of arguments.

Raw command arguments are **not stored by default** because CLI arguments can contain passwords, access tokens or private paths. Use **--record-command** only when you have checked that the arguments contain no secrets.

The runner launches the command directly with shell execution disabled. It records files that you explicitly list with **--input** and **--output**; it is not a general child-process sandbox. If the application spawns helper processes, Windows Security auditing is better for identifying the executable that actually accessed each audited file.

A failed or timed-out process is still recorded. The presence of an output file does not mean the application succeeded; check the recorded exit code.

## 2. Capture GUI applications through Windows auditing

For applications such as Word, Photoshop, GIMP, Blender GUI, or other desktop software, configure the folder SACL and run the watcher with **--windows-audit**. The Windows Security log can report the process path and user context for matching file access events even when the application was not launched by TraceSeed.

See [Windows process and user attribution](windows-attribution.md).

## Integration scope

The command runner is a generic native-process integration, not a set of certified vendor plugins. It can wrap command-line applications available on the host. GUI process attribution is currently implemented through Windows Security auditing only. Linux auditd and macOS Endpoint Security integrations remain future work.

