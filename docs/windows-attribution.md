# Windows process and user attribution

TraceSeed can ingest Windows Security file-system audit events and connect them to artefacts in the provenance graph.

## What is captured

The reader consumes Security log Event ID **4663** for the selected folder. When the folder SACL and system audit policy are correctly configured, a matching event can contain:

- Subject account name, domain, SID, and logon ID.
- Object path and object type.
- Process executable path and process ID.
- Access rights and access mask.
- Event record ID and the host-reported event time.

Microsoft documents that Event 4663 is generated only when the object's SACL contains a matching audit entry. It describes an access right that was used, not merely requested. The event's process information includes PID and executable path.

## Configure one folder

1. Open **PowerShell as Administrator**.
2. From the TraceSeeds repository folder, run:

~~~powershell
Set-ExecutionPolicy -Scope Process Bypass
.\watcher\enable_windows_auditing.ps1 -RootPath "D:\TraceSeedWatch"
~~~

The setup script:
- Enables the system's **Audit File System / Success** subcategory.
- Adds a SACL to the selected folder for the Everyone SID (S-1-1-0).
- Audits create, write, append, attribute-write, and delete-related rights.
- Inherits the audit rule to files and subdirectories.
- Does **not** change the folder's DACL or grant access to anyone.

Use a dedicated, narrow folder. Do not apply this to an entire drive or the whole user profile unless you have designed and tested a log-volume policy.

## Start TraceSeed with Windows auditing

Run the watcher from an elevated PowerShell session so it can read the Security log:

~~~powershell
python .\watcher\traceseed_watch.py "D:\TraceSeedWatch" --output "D:\TraceSeedWatch-History.traceseed.json" --windows-audit
~~~

The first run establishes a Security log record-ID baseline. It does not import old system-wide events into the new session. Later polls ingest new matching Event 4663 records. The manifest stores the audit cursor and a hash of the watched root path so that the same cursor cannot silently be reused for a different folder.

After capturing activity, import the generated manifest in the browser using **Import manifest**. Attributed audit records appear as evidence nodes connected to the related artefact when the path was already in the watcher baseline.

## Remove the folder audit rule

Run elevated PowerShell:

~~~powershell
.\watcher\enable_windows_auditing.ps1 -RootPath "D:\TraceSeedWatch" -Remove
~~~

This removes the script's Everyone audit rules from the selected folder. It deliberately does not disable the machine-wide Audit File System policy because other folders may depend on it.

## Important limitations

- The Security log must be enabled, readable, and retained long enough for TraceSeed to poll it.
- A local administrator can change audit policy, edit the SACL, clear logs, or tamper with the machine. This is not tamper-proof logging against an administrator.
- PID values can be reused. TraceSeed stores the event's process name and PID but does not independently prove executable integrity.
- Event 4663 reports access rights used; DELETE access can also occur during rename workflows. The polling watcher remains responsible for confirming that a path later disappeared.
- Windows Security auditing can generate substantial event volume. Limit auditing to a dedicated directory and monitor log retention.
- Events may not appear if the SACL does not match the access, auditing is disabled, the application uses a different filesystem path, or the process accesses data through a service or remote system.
- The event timestamp comes from the Windows host clock. It is not a trusted external timestamp.
- The setup and reader PowerShell scripts have not yet been run on your actual Windows installation. Validate them with a disposable test folder before relying on the records.

## Source

Microsoft Learn: [Event 4663 — An attempt was made to access an object](https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-4663).

