# AN ALL-USERS INSTALL INTO A FOLDER ORDINARY USERS CAN CHANGE IS NEVER UNSEEN. tools/patch-nsis.cjs (fix 5b) inserts this
# before electron-builder's folder page and makes etiudaFolderLeave its leave function, so it runs on Next. Outside Program
# Files it reads who owns and who may change the folder and its parent by SID, since a Polish Windows names the groups in Polish.
# Where an account other than the trusted ones may, or it cannot be told, a box asks: Yes installs there and No stays on the page.
# A silent run, which shows no page and has nobody to ask, is refused there instead (etiudaStageBegin, code 27).

# What lets an account change what runs: add a file (0x2) or a folder (0x4), delete a child (0x40), delete (0x10000), change
# the DACL (0x40000) or the owner (0x80000), and the generic all (0x10000000) and write (0x40000000) of an inheritable entry.
!define ETIUDA_CHANGE_MASK 0x500D0046
!define ETIUDA_INHERIT_ONLY 0x8
!define ETIUDA_DOMAIN_ADMINS_RID 512
!define ETIUDA_ENTERPRISE_ADMINS_RID 519

!macro etiudaFolderCheck
  Var etiudaFolderBack
  Var etiudaFolderSaid
  Var etiudaFolderWho
  Var etiudaFolderAdmins
  Var etiudaFolderNote

  # [SID] on the stack, its text back, or "unreadable SID".
  Function etiudaSidText
    Exch $0
    Push $1
    Push $2
    System::Call 'advapi32::ConvertSidToStringSidW(p r0, *p .r1) i .r2'
    StrCpy $0 "unreadable SID"
    ${If} $2 <> 0
      # Copied up to its end: a fixed-length read runs past the small buffer the call allocates.
      System::Call 'kernel32::lstrcpynW(w .r0, p r1, i ${NSIS_MAX_STRLEN})'
      System::Call 'kernel32::LocalFree(p r1)'
    ${EndIf}
    Pop $2
    Pop $1
    Exch $0
  FunctionEnd

  # This computer's administrators, in $etiudaFolderAdmins as "|SID|SID|": the direct members of Administrators (a domain group among
  # them by its own SID) and this process's own account where its token holds Administrators enabled. Where the members cannot be read,
  # that account and the local Administrator (RID 500 of this computer's own domain) alone, which $etiudaFolderNote says for the log.
  Function etiudaFolderAdminsRead
    Push $0
    Push $1
    Push $2
    Push $3
    Push $4
    Push $5
    Push $6
    Push $7
    Push $8
    Push $9
    StrCpy $etiudaFolderAdmins "|"
    StrCpy $etiudaFolderNote ""
    System::Call 'advapi32::ConvertStringSidToSidW(w "S-1-5-32-544", *p .r0)'
    System::Call 'advapi32::CheckTokenMembership(p 0, p r0, *i .r2) i .r1'
    ${If} $1 <> 0
    ${AndIf} $2 <> 0
      System::Call 'advapi32::OpenProcessToken(p -1, i 8, *p .r3) i .r1'
      ${If} $1 <> 0
        System::Alloc 512
        Pop $4
        System::Call 'advapi32::GetTokenInformation(p r3, i 1, p r4, i 512, *i .r5) i .r1'
        ${If} $1 <> 0
          System::Call '*$4(p .r5)'
          Push $5
          Call etiudaSidText
          Pop $5
          StrCpy $etiudaFolderAdmins "$etiudaFolderAdmins$5|"
        ${EndIf}
        System::Free $4
        System::Call 'kernel32::CloseHandle(p r3)'
      ${EndIf}
    ${EndIf}
    # The group by its SID's name, which a Polish Windows writes in Polish.
    StrCpy $2 "its name not found"
    System::Call 'advapi32::LookupAccountSidW(p 0, p r0, w .r6, *i ${NSIS_MAX_STRLEN}, w .r7, *i ${NSIS_MAX_STRLEN}, *i .r8) i .r1'
    ${If} $1 <> 0
      System::Call 'netapi32::NetLocalGroupGetMembers(p 0, w r6, i 0, *p .r3, i -1, *i .r4, *i .r5, p 0) i .r2'
      ${If} $2 = 0
        StrCpy $5 0
        ${DoWhile} $5 < $4
          IntOp $8 $5 * ${NSIS_PTR_SIZE}
          IntPtrOp $9 $3 + $8
          System::Call '*$9(p .r9)'
          Push $9
          Call etiudaSidText
          Pop $9
          StrCpy $etiudaFolderAdmins "$etiudaFolderAdmins$9|"
          IntOp $5 $5 + 1
        ${Loop}
        System::Call 'netapi32::NetApiBufferFree(p r3)'
      ${EndIf}
    ${EndIf}
    ${If} $2 != 0
      System::Call 'kernel32::GetComputerNameW(w .r6, *i ${NSIS_MAX_STRLEN}) i .r1'
      System::Alloc 256
      Pop $4
      System::Call 'advapi32::LookupAccountNameW(p 0, w r6, p r4, *i 256, w .r7, *i ${NSIS_MAX_STRLEN}, *i .r8) i .r1'
      # SidTypeDomain (3): the computer's own account domain, whose RID 500 is the local Administrator.
      ${If} $1 <> 0
      ${AndIf} $8 = 3
        Push $4
        Call etiudaSidText
        Pop $5
        StrCpy $etiudaFolderAdmins "$etiudaFolderAdmins$5-500|"
      ${EndIf}
      System::Free $4
      StrCpy $etiudaFolderNote "; the members of Administrators were not read ($2), so only this account and the local Administrator were trusted besides the fixed list"
      DetailPrint "The members of Administrators were not read ($2); only this account and the local Administrator are trusted besides the fixed list."
    ${EndIf}
    System::Call 'kernel32::LocalFree(p r0)'
    Pop $9
    Pop $8
    Pop $7
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  # [SID, inherit-only flag] on the stack, "1" back where the SID is trusted to change what runs, else the SID as text: Administrators,
  # SYSTEM, TrustedInstaller, a domain's Domain Admins or Enterprise Admins, CREATOR OWNER on an inherit-only entry alone, and this
  # computer's administrators (etiudaFolderAdminsRead).
  Function etiudaFolderTrusted
    Exch $1
    Exch
    Exch $0
    Push $2
    Push $3
    Push $4
    Push $5
    Push $6
    Push $0
    Call etiudaSidText
    Pop $2
    StrCpy $3 "0"
    ${If} $2 == "S-1-5-32-544"
    ${OrIf} $2 == "S-1-5-18"
    ${OrIf} $2 == "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464"
      StrCpy $3 "1"
    ${EndIf}
    ${If} $2 == "S-1-3-0"
    ${AndIf} $1 <> 0
      StrCpy $3 "1"
    ${EndIf}
    # Domain Admins and Enterprise Admins by their shape, since their SIDs are a domain's own: authority 5, five subauthorities,
    # the first 21 and the last ${ETIUDA_DOMAIN_ADMINS_RID} or ${ETIUDA_ENTERPRISE_ADMINS_RID}.
    ${If} $3 == "0"
      System::Call 'advapi32::GetSidSubAuthorityCount(p r0) p .r4'
      System::Call '*$4(&i1 .r4)'
      ${If} $4 = 5
        System::Call 'advapi32::GetSidIdentifierAuthority(p r0) p .r4'
        System::Call '*$4(&i4 .r4, &i1 .r5, &i1 .r6)'
        System::Call 'advapi32::GetSidSubAuthority(p r0, i 0) p .r1'
        System::Call '*$1(i .r1)'
        ${If} $4 = 0
        ${AndIf} $5 = 0
        ${AndIf} $6 = 5
        ${AndIf} $1 = 21
          System::Call 'advapi32::GetSidSubAuthority(p r0, i 4) p .r1'
          System::Call '*$1(i .r1)'
          ${If} $1 = ${ETIUDA_DOMAIN_ADMINS_RID}
          ${OrIf} $1 = ${ETIUDA_ENTERPRISE_ADMINS_RID}
            StrCpy $3 "1"
          ${EndIf}
        ${EndIf}
      ${EndIf}
    ${EndIf}
    ${If} $3 == "0"
      ${StrContains} $4 "|$2|" $etiudaFolderAdmins
      ${If} $4 != ""
        StrCpy $3 "1"
      ${EndIf}
    ${EndIf}
    ${If} $3 == "1"
      StrCpy $0 "1"
    ${Else}
      StrCpy $0 $2
    ${EndIf}
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Exch
    Pop $1
    Exch $0
  FunctionEnd

  # [folder, "any" or "self"] on the stack, "1", "0" or "?" back. "1" where the owner is not trusted (etiudaFolderTrusted), where an
  # allowed entry (ACE type 0 or 9) for a SID that is not holds a right above, or where the DACL is NULL; "?" where it cannot be read.
  # "self" passes over inherit-only entries, which reach what the folder holds and not the folder. What was found is in $etiudaFolderWho.
  Function etiudaFolderOpen
    Exch $R1
    Exch
    Exch $R0
    Push $0
    Push $1
    Push $2
    Push $3
    Push $4
    Push $5
    Push $6
    Push $7
    Push $8
    Push $9
    Push $R2
    StrCpy $R2 "?"
    System::Call 'advapi32::GetNamedSecurityInfoW(w R0, i 1, i 5, *p .r9, p 0, *p .r0, p 0, *p .r1) i .r2'
    ${If} $2 = 0
      ${If} $0 P= 0
        StrCpy $R2 "1"
        StrCpy $etiudaFolderWho "$R0: no DACL"
      ${ElseIf} $9 P= 0
        StrCpy $etiudaFolderWho "$R0: no owner"
      ${Else}
        StrCpy $R2 "0"
        Push $9
        Push 0
        Call etiudaFolderTrusted
        Pop $2
        ${If} $2 != "1"
          StrCpy $R2 "1"
          StrCpy $etiudaFolderWho "$R0: $2 owner"
        ${EndIf}
      ${EndIf}
      ${If} $R2 == "0"
        System::Call '*$0(&i1, &i1, &i2, &i2 .r3)'
        StrCpy $4 0
        ${DoWhile} $4 < $3
          System::Call 'advapi32::GetAce(p r0, i r4, *p .r5) i .r2'
          ${If} $2 = 0
            StrCpy $R2 "?"
            StrCpy $etiudaFolderWho "$R0: entry $4 unreadable"
            ${ExitDo}
          ${EndIf}
          System::Call '*$5(&i1 .r6, &i1 .r7, &i2, i .r8)'
          IntOp $7 $7 & ${ETIUDA_INHERIT_ONLY}
          IntOp $2 $8 & ${ETIUDA_CHANGE_MASK}
          ${If} $6 = 0
          ${OrIf} $6 = 9
            ${If} $R1 == "any"
            ${OrIf} $7 = 0
              ${If} $2 <> 0
                IntPtrOp $5 $5 + 8
                Push $5
                Push $7
                Call etiudaFolderTrusted
                Pop $2
                ${If} $2 != "1"
                  IntFmt $8 "0x%08X" $8
                  StrCpy $etiudaFolderWho "$R0: $2 $8"
                  StrCpy $R2 "1"
                  ${ExitDo}
                ${EndIf}
              ${EndIf}
            ${EndIf}
          ${EndIf}
          IntOp $4 $4 + 1
        ${Loop}
      ${EndIf}
      System::Call 'kernel32::LocalFree(p r1)'
    ${Else}
      StrCpy $etiudaFolderWho "$R0: not read, error $2"
    ${EndIf}
    StrCpy $R0 $R2
    Pop $R2
    Pop $9
    Pop $8
    Pop $7
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
    Exch
    Pop $R1
    Exch $R0
  FunctionEnd

  # A folder (on the stack) as an all-users install meets it, in $etiudaFolderSaid: "0" where only trusted accounts own or can change
  # it and its parent, or under Program Files; "1" where another can; "?" where it cannot be told. An existing one is judged by every entry it holds
  # and its parent by those that apply to the parent; a missing one by every entry of the nearest folder above that exists, which it
  # will inherit. A bare drive is read as its root ("D:" alone is that drive's current folder); nothing readable above it reads "?".
  Function etiudaFolderJudge
    Exch $0
    Push $1
    Push $2
    Push $3
    Push $4
    StrCpy $etiudaFolderWho ""
    Call etiudaFolderAdminsRead
    # Resolved first, as Windows will resolve it: "C:\Program Files\..\Users\Public" is no folder under Program Files.
    System::Call 'kernel32::GetFullPathNameW(w r0, i ${NSIS_MAX_STRLEN}, w .r1, i 0) i .r2'
    ${If} $2 > 0
    ${AndIf} $2 < ${NSIS_MAX_STRLEN}
      StrCpy $0 $1
    ${EndIf}
    StrCpy $2 "0"
    StrLen $3 $PROGRAMFILES64
    StrCpy $4 $0 $3
    StrCpy $1 $0 1 $3
    ${If} $4 == $PROGRAMFILES64
    ${AndIf} $1 == "\"
      StrCpy $2 "skip"
    ${EndIf}
    StrLen $3 $PROGRAMFILES
    StrCpy $4 $0 $3
    StrCpy $1 $0 1 $3
    ${If} $4 == $PROGRAMFILES
    ${AndIf} $1 == "\"
      StrCpy $2 "skip"
    ${EndIf}
    ${If} $2 != "skip"
      StrCpy $1 $0
      StrCpy $3 "here"
      StrCpy $4 0
      ${DoUntil} ${FileExists} "$1\*.*"
        IntOp $4 $4 + 1
        ${GetParent} $1 $2
        ${If} $2 == ""
        ${OrIf} $2 == $1
        ${OrIf} $4 > 64
          StrCpy $1 ""
          ${ExitDo}
        ${EndIf}
        StrCpy $1 $2
        StrCpy $3 "above"
      ${Loop}
      ${If} $1 == ""
        StrCpy $2 "?"
      ${Else}
        !insertmacro etiudaFolderRoot $1
        Push $1
        Push "any"
        Call etiudaFolderOpen
        Pop $2
        ${If} $2 != "1"
        ${AndIf} $3 == "here"
          ${GetParent} $0 $1
          StrCpy $4 "?"
          ${If} $1 != ""
            !insertmacro etiudaFolderRoot $1
            Push $1
            Push "self"
            Call etiudaFolderOpen
            Pop $4
          ${EndIf}
          ${If} $4 != "0"
            StrCpy $2 $4
          ${EndIf}
        ${EndIf}
      ${EndIf}
    ${Else}
      StrCpy $2 "0"
    ${EndIf}
    StrCpy $etiudaFolderSaid $2
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  # The folder instFilesPre will install into, read as it reads it (etiudaFolderJudge).
  Function etiudaFolderLeave
    StrCpy $etiudaFolderBack "0"
    ${If} $installMode == "all"
      Push $0
      Push $1
      Push $2
      StrCpy $0 $INSTDIR
      StrCpy $1 $0 1 -1
      ${If} $1 == "\"
        StrCpy $0 $0 -1
      ${EndIf}
      ${StrContains} $1 "${APP_FILENAME}" $INSTDIR
      ${If} $1 == ""
        StrCpy $0 "$0\${APP_FILENAME}"
      ${EndIf}
      Push $0
      Call etiudaFolderJudge
      StrCpy $2 $etiudaFolderSaid
      # "1" where an account that is not trusted can change either folder, which outranks "?", one that could not be read.
      ${If} $2 == "1"
        ${If} $LANGUAGE == 1045
          StrCpy $1 "Ten folder lub folder nad nim mogą zmieniać osoby bez uprawnień administratora, a wraz z nim to, co ${PRODUCT_NAME} uruchamia dla wszystkich. Bezpieczniej w Program Files lub w folderze, którego nie mogą zmieniać. Zainstalować mimo to?"
        ${Else}
          StrCpy $1 "This folder, or the one above it, can be changed by people who are not administrators, and with it what ${PRODUCT_NAME} runs for everyone. Program Files, or a folder they cannot change, is safer. Install here anyway?"
        ${EndIf}
      ${ElseIf} $2 == "?"
        ${If} $LANGUAGE == 1045
          StrCpy $1 "Nie udało się ustalić, kto może zmieniać ten folder ani folder nad nim. Bezpieczniej w Program Files lub w folderze, który mogą zmieniać tylko administratorzy. Zainstalować mimo to?"
        ${Else}
          StrCpy $1 "Setup could not tell who can change this folder, or the one above it. Program Files, or a folder only administrators can change, is safer. Install here anyway?"
        ${EndIf}
      ${EndIf}
      ${If} $2 != "0"
        ${If} ${Cmd} `MessageBox MB_YESNO "$1" /SD IDYES IDNO`
          StrCpy $etiudaFolderBack "1"
        ${EndIf}
      ${EndIf}
      Pop $2
      Pop $1
      Pop $0
    ${EndIf}
    ${If} $etiudaFolderBack == "1"
      Abort
    ${EndIf}
  FunctionEnd
  # A silent run's judge (etiudaStageBegin), which will not compile without it.
  !define ETIUDA_FOLDER_JUDGE
!macroend

!macro etiudaFolderRoot VAR
  Push $R9
  StrCpy $R9 ${VAR} 1 1
  ${If} $R9 == ":"
    StrLen $R9 ${VAR}
    ${If} $R9 = 2
      StrCpy ${VAR} "${VAR}\"
    ${EndIf}
  ${EndIf}
  Pop $R9
!macroend
