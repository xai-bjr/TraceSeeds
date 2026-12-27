#requires -RunAsAdministrator
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateScript({ Test-Path -LiteralPath $_ -PathType Container })]
    [string]$RootPath,
    [switch]$Remove
)

$ErrorActionPreference = "Stop"
$resolvedRoot = (Resolve-Path -LiteralPath $RootPath).Path
$everyone = [System.Security.Principal.SecurityIdentifier]::new("S-1-1-0")
$subCategoryGuid = "{0CCE921D-69AE-11D9-BED3-505054503030}"
$rights = [System.Security.AccessControl.FileSystemRights]::WriteData -bor [System.Security.AccessControl.FileSystemRights]::AppendData -bor [System.Security.AccessControl.FileSystemRights]::WriteAttributes -bor [System.Security.AccessControl.FileSystemRights]::WriteExtendedAttributes -bor [System.Security.AccessControl.FileSystemRights]::Delete -bor [System.Security.AccessControl.FileSystemRights]::DeleteSubdirectoriesAndFiles -bor [System.Security.AccessControl.FileSystemRights]::CreateFiles -bor [System.Security.AccessControl.FileSystemRights]::CreateDirectories
$inheritance = [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit
$propagation = [System.Security.AccessControl.PropagationFlags]::None
$auditFlags = [System.Security.AccessControl.AuditFlags]::Success

# Keep a small state record outside the watched directory. It lets -Remove
# remove only the exact rule TraceSeed added, never every pre-existing
# Everyone audit rule on the folder.
$rootBytes = [System.Text.Encoding]::UTF8.GetBytes($resolvedRoot.ToLowerInvariant())
$shaProvider = [System.Security.Cryptography.SHA256]::Create()
try {
    $rootHashBytes = $shaProvider.ComputeHash($rootBytes)
}
finally {
    $shaProvider.Dispose()
}
$rootHash = [System.BitConverter]::ToString($rootHashBytes).Replace("-", "").ToLowerInvariant()
$stateDirectory = Join-Path $env:ProgramData "TraceSeed"
$statePath = Join-Path $stateDirectory ("windows-audit-" + $rootHash + ".json")

try {
    if ($Remove) {
        if (-not (Test-Path -LiteralPath $statePath -PathType Leaf)) {
            Write-Warning "TraceSeed has no state record for this folder. No SACL entries were removed to avoid deleting pre-existing audit rules."
            exit 0
        }
        $savedState = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        if ($savedState.rootPathHash -ne $rootHash) {
            throw "Saved audit state does not match the selected folder. No changes were made."
        }
        $removeStateRecord = $true
        if ($savedState.addedByTraceSeed -eq $true) {
            $acl = Get-Acl -LiteralPath $resolvedRoot -Audit
            $exact = @($acl.Audit | Where-Object {
                $sid = $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value
                $sid -eq $everyone.Value -and
                $_.FileSystemRights -eq $rights -and
                $_.InheritanceFlags -eq $inheritance -and
                $_.PropagationFlags -eq $propagation -and
                $_.AuditFlags -eq $auditFlags
            })
            foreach ($rule in $exact) { [void]$acl.RemoveAuditRuleSpecific($rule) }
            if ($exact.Count -gt 0) {
                Set-Acl -LiteralPath $resolvedRoot -AclObject $acl
                Write-Host "Removed the exact TraceSeed audit rule from: $resolvedRoot"
            }
            else {
                Write-Warning "The exact TraceSeed rule was not found. The state record was retained; no other audit entries were changed."
                $removeStateRecord = $false
            }
        }
        else {
            Write-Host "The matching audit rule existed before TraceSeed setup; it was left untouched."
        }
        if ($removeStateRecord) {
            Remove-Item -LiteralPath $statePath -Force
        }
        Write-Host "The system-wide Audit File System policy was not disabled."
        exit 0
    }

    $previouslyOwnedRule = $false
    if (Test-Path -LiteralPath $statePath -PathType Leaf) {
        $previousState = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        if ($previousState.rootPathHash -ne $rootHash) {
            throw "Existing TraceSeed state belongs to a different folder. No changes were made."
        }
        $previouslyOwnedRule = ($previousState.addedByTraceSeed -eq $true)
    }

    $acl = Get-Acl -LiteralPath $resolvedRoot -Audit
    $hasEquivalent = $false
    foreach ($rule in $acl.Audit) {
        $sid = $rule.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value
        if ($sid -eq $everyone.Value -and
            $rule.FileSystemRights -eq $rights -and
            $rule.InheritanceFlags -eq $inheritance -and
            $rule.PropagationFlags -eq $propagation -and
            $rule.AuditFlags -eq $auditFlags) {
            $hasEquivalent = $true
            break
        }
    }

    if (-not $hasEquivalent) {
        $newRule = [System.Security.AccessControl.FileSystemAuditRule]::new($everyone, $rights, $inheritance, $propagation, $auditFlags)
        [void]$acl.AddAuditRule($newRule)
        Set-Acl -LiteralPath $resolvedRoot -AclObject $acl
    }

    New-Item -ItemType Directory -Force -Path $stateDirectory | Out-Null
    [pscustomobject]@{
        rootPathHash = $rootHash
        addedByTraceSeed = ((-not $hasEquivalent) -or $previouslyOwnedRule)
        rootLabel = (Split-Path -Leaf $resolvedRoot)
        configuredAt = [DateTime]::UtcNow.ToString("o")
        principalSid = $everyone.Value
        auditPolicy = "Audit File System / Success"
    } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $statePath -Encoding UTF8

    & auditpol.exe /set "/subcategory:$subCategoryGuid" /success:enable
    if ($LASTEXITCODE -ne 0) {
        throw "auditpol failed with exit code $LASTEXITCODE. Review the folder SACL and run -Remove if you want to undo the SACL added by TraceSeed."
    }

    Write-Host ""
    Write-Host "TraceSeed filesystem auditing is configured for:"
    Write-Host "  $resolvedRoot"
    Write-Host "Audited principal: Everyone (S-1-1-0)"
    Write-Host "Audited rights: create/write/append/attributes/delete"
    Write-Host "Audit policy: Audit File System / Success"
    Write-Host "This changes the folder audit SACL, not its access-control permissions."
    Write-Host "Windows may generate many Security events. Monitor Security log size and retention."
    Write-Host ('Remove only the TraceSeed-added folder rule with: .\enable_windows_auditing.ps1 -RootPath "' + $resolvedRoot + '" -Remove')
}
catch {
    Write-Error $_
    exit 1
}
