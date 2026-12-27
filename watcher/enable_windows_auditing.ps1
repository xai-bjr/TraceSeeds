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
# This SACL records successful write/delete-related rights. It does not grant or revoke access.
$rights = [System.Security.AccessControl.FileSystemRights]::WriteData -bor [System.Security.AccessControl.FileSystemRights]::AppendData -bor [System.Security.AccessControl.FileSystemRights]::WriteAttributes -bor [System.Security.AccessControl.FileSystemRights]::WriteExtendedAttributes -bor [System.Security.AccessControl.FileSystemRights]::Delete -bor [System.Security.AccessControl.FileSystemRights]::DeleteSubdirectoriesAndFiles -bor [System.Security.AccessControl.FileSystemRights]::CreateFiles -bor [System.Security.AccessControl.FileSystemRights]::CreateDirectories
$inheritance = [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit
$propagation = [System.Security.AccessControl.PropagationFlags]::None
$auditFlags = [System.Security.AccessControl.AuditFlags]::Success
try {
    $acl = Get-Acl -LiteralPath $resolvedRoot -Audit
    $matching = @($acl.Audit | Where-Object {
        $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -eq $everyone.Value
    })
    if ($Remove) {
        foreach ($rule in $matching) { [void]$acl.RemoveAuditRuleSpecific($rule) }
        Set-Acl -LiteralPath $resolvedRoot -AclObject $acl
        Write-Host "Removed TraceSeed's Everyone audit rules from: $resolvedRoot"
        Write-Host "The system-wide Audit File System policy was not disabled because other folders may rely on it."
        exit 0
    }
    $hasEquivalent = $false
    foreach ($rule in $matching) {
        if (($rule.FileSystemRights -band $rights) -eq $rights -and
            ($rule.InheritanceFlags -band $inheritance) -eq $inheritance -and
            ($rule.AuditFlags -band $auditFlags) -eq $auditFlags) {
            $hasEquivalent = $true
            break
        }
    }
    if (-not $hasEquivalent) {
        $newRule = [System.Security.AccessControl.FileSystemAuditRule]::new($everyone, $rights, $inheritance, $propagation, $auditFlags)
        [void]$acl.AddAuditRule($newRule)
        Set-Acl -LiteralPath $resolvedRoot -AclObject $acl
    }
    & auditpol.exe /set "/subcategory:$subCategoryGuid" /success:enable
    if ($LASTEXITCODE -ne 0) {
        throw "auditpol failed with exit code $LASTEXITCODE. The folder SACL may already have been added; run this script with -Remove to remove it."
    }
    Write-Host ""
    Write-Host "TraceSeed filesystem auditing is configured for: $resolvedRoot"
    Write-Host "Audited principal: Everyone (S-1-1-0)"
    Write-Host "Audited rights: create/write/append/attributes/delete"
    Write-Host "Audit policy: Audit File System / Success"
    Write-Host "This changes the folder audit SACL, not its access-control permissions."
    Write-Host "Windows may generate many Security events. Monitor Security log size and retention."
    Write-Host ('Remove the folder audit rules with: -RootPath "' + $resolvedRoot + '" -Remove')
}
catch {
    Write-Error $_
    exit 1
}
