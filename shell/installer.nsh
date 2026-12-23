# Custom NSIS, inserted by electron-builder into its own installer script at two named points.
# `nsis.include` in electron-builder.js names this file rather than leaving it to be found by
# convention, so moving or renaming it fails the build instead of dropping what is below in silence.

# THE WELCOME PAGE IS FIRST, THEN THE LICENCE, then install-mode. Choosing all-users calls
# UAC_RunElevated; the inner copy starts the wizard again, so those two pages would show twice.
# Both presses sit under UAC_IsInnerInstance and under nothing else, so a per-user install shows
# each page once and the elevated inner copy skips the welcome page and then the licence.
# skipPageIfUpdated already owns its PRE. The define must precede MUI_INTERFACE; the function
# waits for customHeader, after electron-builder has added the UAC plugin directory.
!define MUI_CUSTOMFUNCTION_GUIINIT skipLicenseIfInner
!ifdef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.TurnGuiInit
!endif
# CANCEL STOPS THE TURNING. MUI calls these last in .onUserAbort, after any abort warning box, so none is defined
# (MUI_ABORTWARNING, MUI_UNABORTWARNING, MUI_FINISHPAGE_CANCEL_ENABLED): the box would run with the timer live.
!ifdef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_UNABORT un.TurnStill # plant:turn-unabort-still
!else
  !define MUI_CUSTOMFUNCTION_ABORT etiudaUserAbort # plant:turn-abort-still
!endif
# THE HAND-OFF TO THE ELEVATED COPY STOPS THE TURNING. The outer copy waits on the elevated one, and the elevated copy's work
# (every call it makes as the person who started it) runs in that wait. tools/patch-nsis.cjs (fix 8) puts a call to TurnStill
# before each UAC_RunElevated a window can reach, and to TurnResume where the install-mode page is kept; both sit under this define.
!define ETIUDA_TURN_STILL # plant:turn-handoff-define
!macro customHeader
  Function skipLicenseIfInner
    ${If} ${UAC_IsInnerInstance}
      BringToFront
      SendMessage $HWNDPARENT 0x408 1 0
      SendMessage $HWNDPARENT 0x408 1 0
    ${EndIf}
    # TurnPrepare exists only in the installer compile: the welcome macro inserts it, and this
    # file's uninstaller compile inserts un.TurnPrepare instead, started from un.TurnGuiInit.
    !ifndef BUILD_UNINSTALLER
      Call TurnPrepare
    !endif
  FunctionEnd

  # A build that carries its own copy of the two install checks (Studio, while its pin predates them) defines
  # INSTALL_CHECKS_OWN_COPY, so the copy cut from here into its hooks emits neither and makensis meets no duplicate.
  !ifndef INSTALL_CHECKS_OWN_COPY
  !ifdef BUILD_UNINSTALLER
  # A SHORTCUT OF THIS NAME IN THE OTHER SCOPE goes with this uninstall when no installation is registered there, so a
  # copy that moved between per-user and all-users leaves no dead entry; one still registered keeps its own.
  Function un.RemoveStaleLinks
    Push $0
    ${If} $installMode == "all"
      ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${If} $0 == ""
        SetShellVarContext current
        Delete "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
        Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
        SetShellVarContext all
      ${EndIf}
    ${Else}
      ReadRegStr $0 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${If} $0 == ""
        SetShellVarContext all
        Delete "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
        Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
        SetShellVarContext current
      ${EndIf}
    ${EndIf}
    Pop $0
  FunctionEnd
  !else
  Function CompareSemver
    # Compares $0 (v1, installed) with $1 (v2, installer).
    # Returns $0: -1 if v1 < v2, 0 if v1 == v2, 1 if v1 > v2, 2 if unreadable.
    Push $1
    Push $2
    Push $3
    Push $4
    Push $5
    Push $6
    Push $7
    Push $8
    Push $9
    Push $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4

    StrCmp $0 $1 CmpEqual 0
    StrCmp $0 "" CmpUnreadable 0
    StrCmp $1 "" CmpUnreadable 0

    # Strip build metadata (+...) from $0 into $R0
    StrCpy $R0 $0
    StrCpy $2 0
    LoopStripBuild0:
      StrCpy $3 $R0 1 $2
      StrCmp $3 "" DoneStripBuild0
      StrCmp $3 "+" 0 NextStripBuild0
      StrCpy $R0 $R0 $2
      Goto DoneStripBuild0
      NextStripBuild0:
      IntOp $2 $2 + 1
      Goto LoopStripBuild0
    DoneStripBuild0:

    # Strip build metadata (+...) from $1 into $R1
    StrCpy $R1 $1
    StrCpy $2 0
    LoopStripBuild1:
      StrCpy $3 $R1 1 $2
      StrCmp $3 "" DoneStripBuild1
      StrCmp $3 "+" 0 NextStripBuild1
      StrCpy $R1 $R1 $2
      Goto DoneStripBuild1
      NextStripBuild1:
      IntOp $2 $2 + 1
      Goto LoopStripBuild1
    DoneStripBuild1:

    # Split prerelease (-...) from $R0 -> Core0 ($R0), Pre0 ($R2)
    StrCpy $R2 ""
    StrCpy $2 0
    LoopSplitPre0:
      StrCpy $3 $R0 1 $2
      StrCmp $3 "" DoneSplitPre0
      StrCmp $3 "-" 0 NextSplitPre0
      IntOp $4 $2 + 1
      StrCpy $R2 $R0 "" $4
      StrCpy $R0 $R0 $2
      Goto DoneSplitPre0
      NextSplitPre0:
      IntOp $2 $2 + 1
      Goto LoopSplitPre0
    DoneSplitPre0:

    # Split prerelease (-...) from $R1 -> Core1 ($R1), Pre1 ($R3)
    StrCpy $R3 ""
    StrCpy $2 0
    LoopSplitPre1:
      StrCpy $3 $R1 1 $2
      StrCmp $3 "" DoneSplitPre1
      StrCmp $3 "-" 0 NextSplitPre1
      IntOp $4 $2 + 1
      StrCpy $R3 $R1 "" $4
      StrCpy $R1 $R1 $2
      Goto DoneSplitPre1
      NextSplitPre1:
      IntOp $2 $2 + 1
      Goto LoopSplitPre1
    DoneSplitPre1:

    # Parse Core0 ($R0) into Major0 ($4), Minor0 ($5), Patch0 ($6)
    StrCpy $2 0
    LoopCore0Dot1:
      StrCpy $3 $R0 1 $2
      StrCmp $3 "" CmpUnreadable
      StrCmp $3 "." FoundCore0Dot1 NextCore0Dot1
      NextCore0Dot1:
      IntOp $2 $2 + 1
      Goto LoopCore0Dot1
    FoundCore0Dot1:
      StrCpy $4 $R0 $2
      IntOp $2 $2 + 1
      StrCpy $R4 $R0 "" $2

    StrCpy $2 0
    LoopCore0Dot2:
      StrCpy $3 $R4 1 $2
      StrCmp $3 "" CmpUnreadable
      StrCmp $3 "." FoundCore0Dot2 NextCore0Dot2
      NextCore0Dot2:
      IntOp $2 $2 + 1
      Goto LoopCore0Dot2
    FoundCore0Dot2:
      StrCpy $5 $R4 $2
      IntOp $2 $2 + 1
      StrCpy $6 $R4 "" $2

    # Parse Core1 ($R1) into Major1 ($7), Minor1 ($8), Patch1 ($9)
    StrCpy $2 0
    LoopCore1Dot1:
      StrCpy $3 $R1 1 $2
      StrCmp $3 "" CmpUnreadable
      StrCmp $3 "." FoundCore1Dot1 NextCore1Dot1
      NextCore1Dot1:
      IntOp $2 $2 + 1
      Goto LoopCore1Dot1
    FoundCore1Dot1:
      StrCpy $7 $R1 $2
      IntOp $2 $2 + 1
      StrCpy $R4 $R1 "" $2

    StrCpy $2 0
    LoopCore1Dot2:
      StrCpy $3 $R4 1 $2
      StrCmp $3 "" CmpUnreadable
      StrCmp $3 "." FoundCore1Dot2 NextCore1Dot2
      NextCore1Dot2:
      IntOp $2 $2 + 1
      Goto LoopCore1Dot2
    FoundCore1Dot2:
      StrCpy $8 $R4 $2
      IntOp $2 $2 + 1
      StrCpy $9 $R4 "" $2

    # Validate that numeric parts are non-empty
    StrCmp $4 "" CmpUnreadable 0
    StrCmp $5 "" CmpUnreadable 0
    StrCmp $6 "" CmpUnreadable 0
    StrCmp $7 "" CmpUnreadable 0
    StrCmp $8 "" CmpUnreadable 0
    StrCmp $9 "" CmpUnreadable 0

    IntCmp $4 $7 0 CmpLess CmpGreater
    IntCmp $5 $8 0 CmpLess CmpGreater
    IntCmp $6 $9 0 CmpLess CmpGreater

    # Major, minor and patch are equal. Compare pre-releases
    StrCmp $R2 $R3 CmpEqual 0
    StrCmp $R2 "" CmpGreater 0 # no prerelease is newer than prerelease
    StrCmp $R3 "" CmpLess 0    # prerelease is older than no prerelease

    LoopCmpPre:
      StrCpy $2 0
      LoopId0:
        StrCpy $3 $R2 1 $2
        StrCmp $3 "" FoundEndId0
        StrCmp $3 "." FoundDotId0
        IntOp $2 $2 + 1
        Goto LoopId0
      FoundDotId0:
        StrCpy $4 $R2 $2
        IntOp $2 $2 + 1
        StrCpy $R2 $R2 "" $2
        Goto DoneId0
      FoundEndId0:
        StrCpy $4 $R2
        StrCpy $R2 ""
      DoneId0:

      StrCpy $2 0
      LoopId1:
        StrCpy $3 $R3 1 $2
        StrCmp $3 "" FoundEndId1
        StrCmp $3 "." FoundDotId1
        IntOp $2 $2 + 1
        Goto LoopId1
      FoundDotId1:
        StrCpy $7 $R3 $2
        IntOp $2 $2 + 1
        StrCpy $R3 $R3 "" $2
        Goto DoneId1
      FoundEndId1:
        StrCpy $7 $R3
        StrCpy $R3 ""
      DoneId1:

      StrCmp $4 "" CmpLess 0
      StrCmp $7 "" CmpGreater 0

      # Check if $4 is numeric
      StrCpy $2 0
      StrCpy $5 1
      LoopNum4:
        StrCpy $3 $4 1 $2
        StrCmp $3 "" DoneNum4
        ${If} $3 S< "0"
        ${OrIf} $3 S> "9"
          StrCpy $5 0
          Goto DoneNum4
        ${EndIf}
        IntOp $2 $2 + 1
        Goto LoopNum4
      DoneNum4:

      # Check if $7 is numeric
      StrCpy $2 0
      StrCpy $8 1
      LoopNum7:
        StrCpy $3 $7 1 $2
        StrCmp $3 "" DoneNum7
        ${If} $3 S< "0"
        ${OrIf} $3 S> "9"
          StrCpy $8 0
          Goto DoneNum7
        ${EndIf}
        IntOp $2 $2 + 1
        Goto LoopNum7
      DoneNum7:

      ${If} $5 == 1
      ${AndIf} $8 == 1
        IntCmp $4 $7 0 CmpLess CmpGreater
      ${ElseIf} $5 == 1
      ${AndIf} $8 == 0
        Goto CmpLess
      ${ElseIf} $5 == 0
      ${AndIf} $8 == 1
        Goto CmpGreater
      ${Else}
        StrCmp $4 $7 +3 0
        ${If} "$4" S< "$7"
          Goto CmpLess
        ${Else}
          Goto CmpGreater
        ${EndIf}
      ${EndIf}

      StrCmp $R2 "" 0 LoopCmpPre
      StrCmp $R3 "" 0 LoopCmpPre
      Goto CmpEqual

    CmpLess:
      StrCpy $0 -1
      Goto DoneCmp
    CmpEqual:
      StrCpy $0 0
      Goto DoneCmp
    CmpGreater:
      StrCpy $0 1
      Goto DoneCmp
    CmpUnreadable:
      StrCpy $0 2
      Goto DoneCmp

    DoneCmp:
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Pop $R0
    Pop $9
    Pop $8
    Pop $7
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $1
  FunctionEnd

  Function RecogniseExistingInstallation
    # ONE QUESTION PER RUN, whatever calls this.
    ${If} $RecogniseAsked == "1"
      Return # plant:recognise-once
    ${EndIf}
    StrCpy $RecogniseAsked "1"
    Push $0
    Push $1
    Push $R1
    Push $R2

    StrCpy $InstalledVersion ""
    StrCpy $R2 "0"

    # Check HKLM
    ReadRegStr $0 HKLM "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
    ${If} $0 != ""
      StrCpy $InstalledVersion $0
      StrCpy $R2 "1"
    ${Else}
      ReadRegStr $0 HKLM "${INSTALL_REGISTRY_KEY}" "InstallLocation"
      ${If} $0 != ""
        StrCpy $R2 "1"
      ${EndIf}
    ${EndIf}

    # Check HKCU
    ${If} $R2 == "0"
    ${OrIf} $installMode == "CurrentUser"
      ReadRegStr $1 HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
      ${If} $1 != ""
        StrCpy $InstalledVersion $1
        StrCpy $R2 "1"
      ${Else}
        ReadRegStr $1 HKCU "${INSTALL_REGISTRY_KEY}" "InstallLocation"
        ${If} $1 != ""
          StrCpy $R2 "1"
        ${EndIf}
      ${EndIf}
    ${EndIf}

    ${If} $hasPerMachineInstallation == "1"
    ${OrIf} $hasPerUserInstallation == "1"
      StrCpy $R2 "1"
    ${EndIf}

    ${If} $R2 == "0"
      Goto DoneRecognise
    ${EndIf}

    ${If} $InstalledVersion == ""
      StrCpy $RecogniseMsg "$(RecogniseUnreadableText)"
    ${Else}
      StrCpy $0 $InstalledVersion
      StrCpy $1 "${VERSION}"
      Call CompareSemver
      ${If} $0 == -1
        StrCpy $RecogniseMsg "$(RecogniseOlderText)"
      ${ElseIf} $0 == 0
        StrCpy $RecogniseMsg "$(RecogniseSameText)"
      ${ElseIf} $0 == 1
        StrCpy $RecogniseMsg "$(RecogniseNewerText)"
      ${Else}
        StrCpy $RecogniseMsg "$(RecogniseUnreadableText)"
      ${EndIf}
    ${EndIf}

    MessageBox MB_OKCANCEL|MB_ICONQUESTION "$RecogniseMsg" /SD IDOK IDOK Proceed IDCANCEL Cancel
    Cancel:
      Quit
    Proceed:

    DoneRecognise:
    Pop $R2
    Pop $R1
    Pop $1
    Pop $0
  FunctionEnd
  !endif
  !endif

  # A TREE REMOVED WITHOUT ENTERING A LINK: RMDir /r follows a junction into its target, so run elevated over a folder its
  # user can write, it deletes wherever a link planted there points. Each entry's attributes are read before it is entered,
  # and a link is removed as itself. The folder is on the stack; a drive root is refused, as RMDir /r refuses one.
  !ifdef BUILD_UNINSTALLER
    !define ETIUDA_REMOVE_TREE "un.etiudaRemoveTree"
  !endif
  # Compiled where the name is defined: an unreferenced function is warning 6010, so an installer-pass caller defines it too.
  !ifdef ETIUDA_REMOVE_TREE
  Function ${ETIUDA_REMOVE_TREE}
    Exch $R0
    Push $R1
    Push $R2
    StrLen $R1 $R0
    ${If} $R1 < 4
      Goto etiudaTreeDone
    ${EndIf}
    System::Call 'kernel32::GetFileAttributesW(w R0) i .R1'
    ${If} $R1 = -1
      Goto etiudaTreeDone
    ${EndIf}
    IntOp $R2 $R1 & 0x400
    ${If} $R2 <> 0
      RMDir $R0
      Delete $R0
      Goto etiudaTreeDone
    ${EndIf}
    IntOp $R2 $R1 & 0x10
    ${If} $R2 = 0
      Delete $R0
      Goto etiudaTreeDone
    ${EndIf}
    FindFirst $R1 $R2 "$R0\*.*"
    ${DoWhile} $R2 != ""
      ${If} $R2 != "."
      ${AndIf} $R2 != ".."
        Push "$R0\$R2"
        Call ${ETIUDA_REMOVE_TREE}
      ${EndIf}
      FindNext $R1 $R2
    ${Loop}
    FindClose $R1
    RMDir $R0
    etiudaTreeDone:
    Pop $R2
    Pop $R1
    Pop $R0
  FunctionEnd
  !endif

  # WHAT A RUN LEFT BESIDE THE INSTALL (the folder on the stack): a stopped run's stage, and the copies aside kept under a number
  # (etiudaSwap). Each is read by its own list where that list has its count, else by the install's, which then stands in as an
  # update reads a copy installed before the list; the folder's own list goes last. A folder by a stage's name with no list is a
  # person's (etiudaStageBegin) and is left. Uninstaller only, where the list is defined.
  !ifdef BUILD_UNINSTALLER & ETIUDA_FILES
  Function un.etiudaBesideClear
    Exch $R0
    Push $R1
    Push $R7
    Push $R8
    Push $R9
    StrCpy $R1 0
    unBesideNext:
      StrCpy $R7 "$R0${ETIUDA_STAGE_SUFFIX}"
      StrCmp $R1 0 unBesideStage
      IntCmp $R1 9 unBesideNumbered unBesideNumbered
        IntOp $R8 $R1 - 9
        StrCpy $R7 "$R7.$R8"
      unBesideStage:
        IfFileExists "$R7\${ETIUDA_FILES}" unBesideOne unBesideOn
      unBesideNumbered:
        StrCpy $R7 "$R0${ETIUDA_ASIDE_SUFFIX}.$R1"
      unBesideOne:
      IfFileExists "$R7\*.*" 0 unBesideOn
        StrCpy $R8 "$R7\${ETIUDA_FILES}"
        ReadINIStr $R9 $R8 "end" "count"
        StrCmp $R9 "" 0 unBesideOwn
          StrCpy $R8 "$R0\${ETIUDA_FILES}"
          StrCpy $R9 "1"
          Goto unBesideWalk
        unBesideOwn:
          StrCpy $R9 "0"
        unBesideWalk:
        Push ""
        Call un.etiudaAsideClear
        Delete "$R7\${ETIUDA_FILES}"
        RMDir "$R7"
      unBesideOn:
      IntOp $R1 $R1 + 1
      IntCmp $R1 18 unBesideNext unBesideNext
    ClearErrors
    Pop $R9
    Pop $R8
    Pop $R7
    Pop $R1
    Pop $R0
  FunctionEnd

  # ONE FOLDER LEFT BESIDE THE INSTALL ($R7) loses only the program's files and the folders they empty: what its list ($R8) names, with
  # $R9 "1" (the install's list standing in) resources and locales whole, and beside the program the uninstaller's icon and any .dll,
  # .exe or .pak (etiudaListWalk's rule). The list is read to the end and left to the caller. No link is entered; plain jumps (im16).
  Function un.etiudaAsideClear
    Exch $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    Push $R6
    StrCmp $R0 "" 0 unAsideList
      System::Call 'kernel32::GetFileAttributesW(w R7) i .R3'
      IntCmp $R3 -1 unAsideOut
      IntOp $R3 $R3 & 0x410
      IntCmp $R3 0x10 0 unAsideOut unAsideOut
    unAsideList:
    FindFirst $R1 $R2 "$R7$R0\*.*"
    unAsideNext:
      StrCmp $R2 "" unAsideDone
      StrCmp $R2 "." unAsideSkip
      StrCmp $R2 ".." unAsideSkip
      StrCpy $R3 "$R7$R0\$R2"
      System::Call 'kernel32::GetFileAttributesW(w R3) i .R3'
      IntCmp $R3 -1 unAsideSkip
      IntOp $R5 $R3 & 0x400
      IntCmp $R5 0 0 unAsideSkip unAsideSkip
      StrCpy $R4 "$R0\$R2" "" 1
      StrCpy $R6 ""
      StrCmp $R9 "1" 0 unAsideKind
        StrCmp $R4 "resources" unAsideWide
        StrCmp $R4 "locales" unAsideWide
        StrCpy $R5 $R4 10
        StrCmp $R5 "resources\" unAsideWide
        StrCpy $R5 $R4 8
        StrCmp $R5 "locales\" unAsideWide unAsideKind
      unAsideWide:
        StrCpy $R6 "wide"
      unAsideKind:
      IntOp $R5 $R3 & 0x10
      IntCmp $R5 0 unAsideFile
        ReadINIStr $R5 $R8 "dirs" $R4
        StrCmp $R5 "" 0 unAsideInto
        StrCmp $R6 "wide" unAsideInto unAsideSkip
      unAsideInto:
        Push "$R0\$R2"
        Call un.etiudaAsideClear
        RMDir "$R7$R0\$R2"
        Goto unAsideSkip
      unAsideFile:
        ReadINIStr $R5 $R8 "files" $R4
        StrCmp $R5 "" 0 unAsideOurs
        StrCmp $R6 "wide" unAsideOurs
        StrCmp $R0 "" 0 unAsideSkip
        StrCmp $R2 "uninstallerIcon.ico" unAsideOurs
        StrCpy $R5 $R2 "" -4
        StrCmp $R5 ".dll" unAsideOurs
        StrCmp $R5 ".exe" unAsideOurs
        StrCmp $R5 ".pak" unAsideOurs unAsideSkip
      unAsideOurs:
        Delete "$R7$R0\$R2"
      unAsideSkip:
        FindNext $R1 $R2
        Goto unAsideNext
    unAsideDone:
    FindClose $R1
    unAsideOut:
    ClearErrors
    Pop $R6
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Pop $R0
  FunctionEnd
  !endif

  # The hand-off's version test (etiudaHandoffRun): on the stack a per-user copy's version, then the build's; it leaves "newer"
  # where the first is, by number part by part and a release over its own prerelease, else "". Unreadable reads older.
  !ifdef BUILD_UNINSTALLER & ETIUDA_HANDOFF_SWITCH
  Function un.etiudaVersionNewer
    Exch $R1
    Exch
    Exch $R0
    Push $R2
    Push $R3
    Push $R4
    StrCpy $R4 ""
  etiudaVerPart:
    IntOp $R2 $R0 + 0
    IntOp $R3 $R1 + 0
    IntCmp $R2 $R3 0 etiudaVerDone etiudaVerNewer
    Push $R0
    Call un.etiudaVersionRest
    Pop $R0
    Push $R1
    Call un.etiudaVersionRest
    Pop $R1
    StrCmp $R0 "" etiudaVerLastA
    StrCmp $R0 "-" etiudaVerLastA etiudaVerPart
  etiudaVerLastA:
    StrCmp $R1 "" etiudaVerEnds
    StrCmp $R1 "-" etiudaVerEnds etiudaVerPart
  etiudaVerEnds:
    StrCmp $R0 "" 0 etiudaVerDone
    StrCmp $R1 "-" etiudaVerNewer etiudaVerDone
  etiudaVerNewer:
    StrCpy $R4 "newer"
  etiudaVerDone:
    StrCpy $R0 $R4
    Pop $R4
    Pop $R3
    Pop $R2
    Exch $R0
    Exch
    Pop $R1
  FunctionEnd
  # What follows a version's first number: the rest after its dot, "-" where a prerelease follows, else "".
  Function un.etiudaVersionRest
    Exch $R0
    Push $R2
    Push $R3
  etiudaVerRestDigit:
    StrCpy $R2 $R0 1
    StrCmp $R2 "" etiudaVerRestEnd
    IntOp $R3 $R2 + 0
    StrCmp $R3 $R2 0 etiudaVerRestSep
    StrCpy $R0 $R0 "" 1
    Goto etiudaVerRestDigit
  etiudaVerRestSep:
    StrCmp $R2 "." 0 etiudaVerRestPre
    StrCpy $R0 $R0 "" 1
    Goto etiudaVerRestEnd
  etiudaVerRestPre:
    StrCmp $R2 "-" 0 etiudaVerRestNone
    StrCpy $R0 "-"
    Goto etiudaVerRestEnd
  etiudaVerRestNone:
    StrCpy $R0 ""
  etiudaVerRestEnd:
    Pop $R3
    Pop $R2
    Exch $R0
  FunctionEnd
  !endif

  # The swap's walks (etiudaDropOldFiles, etiudaListWalk), the stage's judge (etiudaStageWhole) and the catch-all, in the installer
  # only: here, after electron-builder's !addplugindir, because its System::Call compiled where this file is read breaks makensis 3.12's every later one.
  !ifndef BUILD_UNINSTALLER
  !ifmacrodef etiudaDropOldFilesFunction
    !insertmacro etiudaDropOldFilesFunction
  !endif
  !ifmacrodef etiudaListWalkFunction
    !insertmacro etiudaListWalkFunction
  !endif
  !ifmacrodef etiudaCatchAllFunctions
    !insertmacro etiudaCatchAllFunctions
  !endif
  !endif
!macroend

# The cache directory, taken from electron-builder's own define rather than spelled a second time
# and left to drift: the define is "<name>-updater\installer.exe" and this is everything before the
# file. If that tail ever changes, the strip leaves the string whole and the build stops here.
!searchreplace UPDATER_CACHE_DIR "${APP_INSTALLER_STORE_FILE}" "\installer.exe" ""
!if "${UPDATER_CACHE_DIR}" == "${APP_INSTALLER_STORE_FILE}"
  !error "APP_INSTALLER_STORE_FILE is ${APP_INSTALLER_STORE_FILE}, which no longer ends in \installer.exe"
!endif

!macro customInstall
  # Add or remove programs, and every tool that asks Windows where a program sits, read the folder
  # from InstallLocation, which electron-builder writes into its own key and not into this one.
  # Written before the context dance below, because SHELL_CONTEXT follows SetShellVarContext.
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "InstallLocation" "$INSTDIR"

  # THE .ec FILE TYPE IN THE INSTALLER'S LANGUAGE: electron-builder names it once, from
  # fileAssociations in electron-builder.js, which is the English. registerFileAssociations has run
  # by now, into the same key; 1045 is Polish, and the name is ui-lang.js's for "Etiuda catalog file".
  # Its open verb's label is electron-builder's "Open with <productName>", English too.
  # Only a build that registers the type writes here: Studio includes this file and claims no
  # type. The macro is defined after this file is read, so the test is made at insertion.
  !ifmacrodef registerFileAssociations
  ${If} $LANGUAGE == 1045
    WriteRegStr SHELL_CONTEXT "Software\Classes\Etiuda catalog" "" "Plik katalogu Etiudy"
    WriteRegStr SHELL_CONTEXT "Software\Classes\Etiuda catalog\shell\open" "" "Otwórz w Etiudzie Desk"
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
  ${EndIf}
  !endif

  # THE OLD etiuda: LINK, which earlier builds registered, goes at install and upgrade, and only while it still opens this desk:
  # another program's is left as it is. From where an earlier install wrote it, then from the installing account's HKCU, where the
  # desk's own start wrote it. Nothing opens an invitation by link now.
  !ifmacrodef registerFileAssociations
  ReadRegStr $0 SHELL_CONTEXT "Software\Classes\etiuda\shell\open\command" ""
  ${If} $0 == `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"`
    DeleteRegKey SHELL_CONTEXT "Software\Classes\etiuda" # plant:link-old-key
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Classes\etiuda\shell\open\command" ""
  ${If} $0 == `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"`
    DeleteRegKey HKCU "Software\Classes\etiuda"
  ${EndIf}
  !endif

  # Another account's per-user copy is handed off at its next sign-in (etiudaHandoffSet), Studio's included (STUDIO'S CUT, below).
  !ifmacrodef etiudaHandoffSet
    !insertmacro etiudaHandoffSet
  !endif

  # THE UPDATER'S CACHE, which nothing here will ever spend: installApplicationFiles copies the
  # whole setup.exe into LOCALAPPDATA for electron-updater, this product has no auto-update, and
  # electron-builder offers no switch to stop the copy. So it is taken back at install rather than
  # at uninstall, or a customer carries the installer's full weight for as long as the app is here.
  # The context is set as the copy set it, or an all-users install deletes under ProgramData.
  ${if} $installMode == "all"
    SetShellVarContext current
  ${endif}
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\${UPDATER_CACHE_DIR}"
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}
!macroend

# ETIUDA IS ASKED TO CLOSE, NEVER STOPPED. The installer signals the running desk to seal its tabs and close, followed
# by taskkill without /F; the desk keeps in-progress tabs sealed on disk without a modal, or asks where it cannot, and
# the installer waits and says so. Still open after that, it asks for Retry; a silent install gives up there with 1618,
# the retry-later code README.md lists, and leaves the installed version as it was. Both sentences name ${PRODUCT_NAME}.
!macro customCheckAppRunning
  Push $R5
  Push $R6
  Push $R7
  Push $R8
  Push $R9
  Push $R4
  # Run by another account's sign-in, the uninstaller hands off that account's per-user copy and quits here (etiudaHandoffRun).
  !ifdef BUILD_UNINSTALLER & ETIUDA_HANDOFF_SWITCH
  !insertmacro etiudaHandoffRun
  !endif
  ${If} $LANGUAGE == 1045
    StrCpy $R6 "Program ${PRODUCT_NAME} jest uruchomiony; instalator zamknie go przed kontynuacją."
    StrCpy $R9 "Program ${PRODUCT_NAME} jest uruchomiony. Należy go zamknąć i wybrać Ponów."
  ${Else}
    StrCpy $R6 "${PRODUCT_NAME} is running, and the installer will close it before going on."
    StrCpy $R9 "${PRODUCT_NAME} is running. Close it, then choose Retry."
  ${EndIf}
  # An all-users install looks in every session, since every account runs its files; a per-user install looks in this
  # account's alone, since another account's copy runs from that account's own folder.
  StrCpy $R5 `/FI "USERNAME eq %USERNAME%" `
  ${If} $installMode == "all"
    StrCpy $R5 ""
  ${EndIf}
  StrCpy $R7 0
  # EACH cmd.exe LINE IS WRAPPED IN ONE MORE PAIR OF QUOTES: cmd.exe strips the first and the last quote of a line after /C that opens
  # with one, and without the pair the rest does not parse: a running program read as closed and the close line never ran.
  # tests/installer-mends.mjs im8 runs these lines as nsExec passes them.
  ${Do}
    nsExec::Exec `"$SYSDIR\cmd.exe" /C ""$SYSDIR\tasklist.exe" $R5/FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\"""` ; plant:close-sees-program
    Pop $R8
    ${If} $R8 != 0
      ${ExitDo}
    ${EndIf}
    # Another account's copy is looked for before anything is closed: found, the run goes straight to Retry, or to 1618 when
    # silent, with the person's own copy still open. A per-user install never sees another account's, so it does not look.
    ${If} $R7 == 0
      ${If} $installMode == "all"
        nsExec::Exec `"$SYSDIR\cmd.exe" /C ""$SYSDIR\tasklist.exe" /FI "USERNAME ne %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\"""` ; plant:other-account-first
        Pop $R8
        ${If} $R8 == 0
          StrCpy $R7 20
        ${EndIf}
      ${EndIf}
    ${EndIf}
    ${If} $R7 == 0
      DetailPrint "$R6"
      # Only this account's own copy is asked to close; another person's is never ended. With none of its own open there
      # is nothing to wait for, so the run goes straight to Retry, or to 1618 when silent.
      nsExec::Exec `"$SYSDIR\cmd.exe" /C ""$SYSDIR\tasklist.exe" /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\"""`
      Pop $R8
      ${If} $R8 == 0
        ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
          StrCpy $R4 "instdir"
        ${Else}
          StrCpy $R4 ""
        ${EndIf}
        # The desk's installer asks through etiudaAskClose (below): an install into another folder, or all-users over a
        # per-user copy, has no program in $INSTDIR yet, and no program a non-administrator can write runs elevated.
        # Studio's installer asks the same way (STUDIO'S CUT, below). An uninstaller asks through $INSTDIR's program alone, and only
        # without administrator rights; a script that has not read UAC.nsh asks through it always (tests/test.js 1152e preprocesses
        # this hook alone).
        !ifmacrodef etiudaAskClose & _UAC_IsInnerInstance
          !insertmacro etiudaAskClose
        !else
          # With administrator rights the desk's uninstaller starts no program a non-administrator may have written: the close
          # below reaches the copy by its process. Studio's carries the define (STUDIO'S CUT, below).
          !ifdef ETIUDA_ASIDE_SUFFIX & UAC_IsAdmin
            ${If} ${UAC_IsAdmin}
              StrCpy $R4 ""
            ${EndIf}
          !endif
          ${If} $R4 == "instdir"
            nsExec::Exec /TIMEOUT=3000 `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --update-close`
            Pop $R8
          ${EndIf}
        !endif
        nsExec::Exec `"$SYSDIR\cmd.exe" /C ""$SYSDIR\taskkill.exe" /IM "${APP_EXECUTABLE_FILENAME}" /FI "USERNAME eq %USERNAME%""` ; plant:installer-asks-close
        Pop $R8
      ${Else}
        StrCpy $R7 20
      ${EndIf}
    ${EndIf}
    IntOp $R7 $R7 + 1
    ${If} $R7 > 20
      ${If} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$R9" /SD IDCANCEL IDRETRY`
        StrCpy $R7 0
      ${Else}
        !ifmacrodef etiudaFailLog
          !insertmacro etiudaFailLog 1618 "${APP_EXECUTABLE_FILENAME} was still running" "none"
        !endif
        # The installer's files staged beside the install go with it (etiudaStageAbort, below; Studio's too).
        !ifmacrodef etiudaStageAbort
          !insertmacro etiudaStageAbort
        !endif
        SetErrorLevel 1618
        Quit ; plant:installer-gives-up
      ${EndIf}
    ${Else}
      Sleep 1000
    ${EndIf}
  ${Loop}
  Pop $R4
  Pop $R9
  Pop $R8
  Pop $R7
  Pop $R6
  Pop $R5
!macroend

# AN UPDATE'S UNINSTALL LEAVES THE FILES WHERE THEY ARE. This build's installer never runs it over the folder it replaces:
# it stages the new files beside that folder and swaps the two whole (etiudaSwap, below). Run over another folder, an
# install moved with /D or the per-user copy an all-users install replaces, it leaves that folder, and the installer then
# deletes from it only its own files (etiudaDropOld). A plain uninstall removes the folder, as electron-builder's does,
# without entering a link (un.etiudaRemoveTree).
!macro customRemoveFiles
  # What a run left beside the folder loses the program's files first, while the folder's own list can still be read
  # (un.etiudaBesideClear); anything else there is a person's and stays. Studio's carries the list's define (STUDIO'S CUT, below).
  !ifdef ETIUDA_FILES
  ${IfNot} ${isUpdated}
    Push $INSTDIR
    Call un.etiudaBesideClear
  ${EndIf}
  !endif
  ${IfNot} ${isUpdated} ; plant:update-keeps-files
    SetOutPath $TEMP
    Push $INSTDIR
    Call un.etiudaRemoveTree
    # A FOLDER THE REMOVAL COULD NOT TAKE (a file in it held open) is named, and the uninstall stops with 2 before electron-builder's
    # section removes the shortcuts and the registration, so the entry stays in Apps to be run again, never a success.
    ${If} ${FileExists} "$INSTDIR"
      DetailPrint `"$INSTDIR" is still there: a file in it is in use.`
      MessageBox MB_OK|MB_ICONSTOP "$(etiudaUninstallLeft)" /SD IDOK
      SetErrorLevel 2 # plant:uninstall-left-code
      Abort # plant:uninstall-left-stops
    ${EndIf}
    # The copy an update set aside beside the folder (etiudaSwap) goes with it, where it still holds the program.
    !ifdef ETIUDA_ASIDE_SUFFIX
      ${If} ${FileExists} "$INSTDIR${ETIUDA_ASIDE_SUFFIX}\${APP_EXECUTABLE_FILENAME}"
        Push "$INSTDIR${ETIUDA_ASIDE_SUFFIX}"
        Call un.etiudaRemoveTree
      ${EndIf}
    !endif
  ${EndIf}
!macroend

# ONE SWITCH FOR THE LICENCE. Defined, a ticked box removes the whole folder, licence
# included. Reset keeps those two files; the lists differ on purpose. Comment this
# line out and the same tick keeps etiuda-license.js and etiuda-revoked.json.
!define ETIUDA_REMOVE_LICENCE_WITH_DATA ; plant:uninstall-licence-goes

!macro customUnInstall
  # AN UNINSTALL REMOVES THE SHORTCUTS OF ITS OWN BUILD'S NAME in the scope it runs in, whatever the registration key says. Hardening:
  # the stock uninstaller reads the name back from that key and falls back to the ordinary product's, so where the value cannot be read
  # (an uninstaller started inside a packaged app's private view of the registry; a key damaged or cleaned by a tool) a build registered
  # under another shortcut name, as the Test Service build is, would leave its own behind. Never on an update, never under
  # --keep-shortcuts, as the stock deletion keeps them. It stands outside the own-copy guard: Studio's cut of this hook carries it.
  ${IfNot} ${isKeepShortcuts} # plant:own-links-keep
  ${AndIfNot} ${isUpdated} # plant:own-links-update
    Delete "$SMPROGRAMS\${SHORTCUT_NAME}.lnk" # plant:own-links-menu
    Delete "$DESKTOP\${SHORTCUT_NAME}.lnk" # plant:own-links-desktop
  ${EndIf}

  # The all-users copy's hand-off to other accounts goes with it (etiudaHandoffClear), Studio's included (STUDIO'S CUT, below).
  !ifmacrodef etiudaHandoffClear
    !insertmacro etiudaHandoffClear
  !endif

  !ifndef INSTALL_CHECKS_OWN_COPY
  ${IfNot} ${isKeepShortcuts}
    Call un.RemoveStaleLinks
  ${EndIf}
  !endif

  # START WITH WINDOWS: this account's Run value goes with the desk (never on an update), and only while it still starts
  # this install's program. Two names: the desk's own, which it writes since this build, and Electron's default id,
  # "electron.app." and the product name, which earlier builds wrote under.
  ${IfNot} ${isUpdated}
    Push $R8
    Push $R9
    StrCpy $R8 `"$INSTDIR\${APP_EXECUTABLE_FILENAME}"`
    StrLen $R9 $R8
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    StrCpy $0 $0 $R9
    ${If} $0 == $R8
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    ${EndIf}
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"
    StrCpy $0 $0 $R9
    ${If} $0 == $R8
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"
    ${EndIf}
    Pop $R9
    Pop $R8
  ${EndIf}

  # THE etiuda: LINK goes with the desk, and only while it still opens this desk: another program's is left as it is.
  # From where the install wrote it, then from the uninstalling account's HKCU, where the desk's own start writes it.
  !ifmacrodef unregisterFileAssociations
  ReadRegStr $0 SHELL_CONTEXT "Software\Classes\etiuda\shell\open\command" ""
  ${If} $0 == `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"`
    DeleteRegKey SHELL_CONTEXT "Software\Classes\etiuda" # plant:f6-link-gone
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Classes\etiuda\shell\open\command" ""
  ${If} $0 == `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"`
    DeleteRegKey HKCU "Software\Classes\etiuda"
  ${EndIf}

  # THE CATALOG'S EXTENSION KEY goes with the desk only while it is still ours alone: electron-builder's unassociation, which runs
  # after this, takes the class and its OpenWithProgids value and never the key. Its default must name this desk's class, and no
  # OpenWithProgids entry, other value, subkey or this account's UserChoice may name anything else; any of those leaves it, and so
  # does an enumeration that has not ended by its 256th entry.
  # The test build renames both defines (tools/test-identity.cjs ownNamesNsh); tests/uninstall-ext.mjs holds the block.
  !ifndef ETIUDA_EC_EXT
    !define ETIUDA_EC_EXT "ec"
    !define ETIUDA_EC_CLASS_KEY "Software\Classes\Etiuda catalog"
  !endif
  ${IfNot} ${isUpdated} # plant:ext-updated
    Push $R3
    Push $R4
    Push $R5
    StrCpy $R5 "${ETIUDA_EC_CLASS_KEY}" "" 17
    ReadRegStr $R3 SHELL_CONTEXT "Software\Classes\.${ETIUDA_EC_EXT}" ""
    ${If} $R3 != $R5 # plant:ext-default
      StrCpy $R5 ""
    ${EndIf}
    StrCpy $R4 0
    ${DoWhile} $R5 != ""
      ${If} $R4 > 255 # plant:ext-cap-progids
        StrCpy $R5 ""
        ${ExitDo}
      ${EndIf}
      ClearErrors
      EnumRegValue $R3 SHELL_CONTEXT "Software\Classes\.${ETIUDA_EC_EXT}\OpenWithProgids" $R4
      ${If} ${Errors}
        ${ExitDo}
      ${ElseIf} $R3 != ""
      ${AndIf} $R3 != $R5 # plant:ext-progids
        StrCpy $R5 ""
      ${EndIf}
      IntOp $R4 $R4 + 1
    ${Loop}
    StrCpy $R4 0
    ${DoWhile} $R5 != ""
      ${If} $R4 > 255 # plant:ext-cap-values
        StrCpy $R5 ""
        ${ExitDo}
      ${EndIf}
      ClearErrors
      EnumRegValue $R3 SHELL_CONTEXT "Software\Classes\.${ETIUDA_EC_EXT}" $R4
      ${If} ${Errors}
        ${ExitDo}
      ${ElseIf} $R3 != ""
        StrCpy $R5 "" # plant:ext-values
      ${EndIf}
      IntOp $R4 $R4 + 1
    ${Loop}
    StrCpy $R4 0
    ${DoWhile} $R5 != ""
      ${If} $R4 > 255 # plant:ext-cap-subkeys
        StrCpy $R5 ""
        ${ExitDo}
      ${EndIf}
      ClearErrors
      EnumRegKey $R3 SHELL_CONTEXT "Software\Classes\.${ETIUDA_EC_EXT}" $R4
      ${If} ${Errors}
      ${OrIf} $R3 == ""
        ${ExitDo}
      ${ElseIf} $R3 != "OpenWithProgids" # plant:ext-subkeys
        StrCpy $R5 ""
      ${EndIf}
      IntOp $R4 $R4 + 1
    ${Loop}
    ${If} $R5 != ""
      ReadRegStr $R3 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.${ETIUDA_EC_EXT}\UserChoice" "ProgId"
      ${If} $R3 != ""
      ${AndIf} $R3 != $R5 # plant:ext-userchoice
        StrCpy $R5 ""
      ${EndIf}
    ${EndIf}
    ${If} $R5 != ""
      DeleteRegKey SHELL_CONTEXT "Software\Classes\.${ETIUDA_EC_EXT}" # plant:ext-gone
    ${EndIf}
    Pop $R5
    Pop $R4
    Pop $R3
  ${EndIf}
  !endif

  # THE DESK'S OWN DATA STEP. A build with its own Remove my data step (Studio, packaging/installer-pages.nsh
  # un.RemoveUserData, with its own keep list) defines OWN_UNINSTALL_DATA_STEP, so the copy cut from here into its
  # hooks emits none of it: no $RemoveMyData or un.ClearDeskFolder it never declares, and none of the desk's keep rules.
  !ifndef OWN_UNINSTALL_DATA_STEP
  # An update's silent uninstall carries /KEEP_APP_DATA or --updated. Either one keeps the desk's
  # data, whatever the checkbox, and this runs before any folder is removed.
  Push $R0
  Push $R1
  Push $R2
  StrCpy $R0 $CMDLINE
  unResetScan:
    StrCpy $R1 $R0 14
    StrCmp $R1 "/KEEP_APP_DATA" unResetHit
    StrCpy $R1 $R0 9
    StrCmp $R1 "--updated" unResetHit
    StrLen $R2 $R0
    IntCmp $R2 0 unResetDone
    StrCpy $R0 $R0 "" 1
    Goto unResetScan
  unResetHit:
    StrCpy $RemoveMyData "0" ; plant:update-keeps-data
  unResetDone:
    Pop $R2
    Pop $R1
    Pop $R0
    StrCmp $installMode "all" unOwnSession
    Push $RemoveMyData
    Call un.etiudaOwnInstall
    Pop $RemoveMyData
    Goto unOwnAsked
    unOwnSession:
    Push $RemoveMyData
    Call un.etiudaOwnSession
    Pop $RemoveMyData
    unOwnAsked:

  ${If} $RemoveMyData == "1"
    ${If} $installMode == "all"
      SetShellVarContext current
    ${EndIf}
    # THE PERSON'S OWN PROFILE, where an administrator of another account answered the elevation prompt: the instance that started
    # this one runs as the person and clears there (etiudaDeskDataRun). The same account, or no such instance, clears here as before.
    Push $R8
    Push $R9
    StrCpy $R8 $APPDATA
    !insertmacro etiudaAsUser etiudaDeskDataRun
    # What the person's instance left, handed back in $R8: its own variables are not seen here.
    ${If} $R9 == "ran"
      StrCpy $etiudaKeptFolder $R8
    ${EndIf}
    ${If} $R9 != "ran"
      # An elevated instance whose hand-off to the person's failed clears nothing: never the administrator's own profile in its place.
      ${If} $R9 == "same"
      ${OrIfNot} ${UAC_IsInnerInstance}
        !insertmacro etiudaDeskDataClear
      ${Else}
        Push "the data of the Windows account that started the uninstall"
        Call un.etiudaLeftLog
        StrCpy $etiudaKeptNote "$\r$\n$\r$\n$(etiudaDataMayBeKept)"
      ${EndIf}
    ${EndIf}
    Pop $R9
    Pop $R8
    # A folder left with catalogs in it is named on the last page, where no stronger note is set.
    ${If} $etiudaKeptFolder != ""
      ${If} $etiudaKeptNote == ""
        StrCpy $etiudaKeptNote "$\r$\n$\r$\n$(etiudaCatalogsKept)$\r$\n$etiudaKeptFolder"
      ${EndIf}
    ${EndIf}
    ${If} $installMode == "all"
      SetShellVarContext all
    ${EndIf}
  ${EndIf}
  !endif
!macroend

# AN UPGRADE IS ALL OR NOTHING. tools/patch-nsis.cjs (fix 7) has electron-builder's install section call these: the new
# files go into "<folder>.setup-staging" beside the install while the older copy stays installed, registered and
# startable; only then is the app closed and the folder swapped by two renames, the older copy aside to
# "<folder>.setup-previous" and back if the second rename will not go. A copy in that folder keeps its registration until
# it is written over; the copy aside stays until the new one has started. Installer only, and after Studio's five hooks.
# What a run leaves beside the folder, and the list it is read by, are also the uninstaller's (customRemoveFiles), so these three
# names are defined for both passes.
!define ETIUDA_ASIDE_SUFFIX ".setup-previous"
!define ETIUDA_STAGE_SUFFIX ".setup-staging"
# The install's own list (shell/install-files.cjs), written into the package by electron-builder.js once it is signed.
!define ETIUDA_FILES "etiuda-files.ini"
# The all-users install's hand-off to every other account (etiudaHandoffSet): its Active Setup component, the switch its command
# carries, and its version, one per build, each number under 65536 and with no leading zero, as Active Setup compares them.
!define ETIUDA_HANDOFF_KEY "Software\Microsoft\Active Setup\Installed Components\${APP_ID}.per-user-copy"
!define ETIUDA_HANDOFF_SWITCH "/PER_USER_COPY"
!define /date ETIUDA_HANDOFF_VERSION "%Y,1%m%d,1%H%M,1%S"
!ifndef BUILD_UNINSTALLER
Var etiudaWalkRoot
Var etiudaWalkIni
Var etiudaWalkWide
Var etiudaWalkMode
Var etiudaBase
Var etiudaStage
Var etiudaParentMade
Var etiudaAside
Var etiudaAsideMade
Var etiudaRunOld
Var etiudaOldDir
Var etiudaOldUserDir
Var etiudaDropRoot
Var etiudaDropList
Var etiudaRenameTries
Var etiudaMakeTries
Var etiudaWholeFile
Var etiudaFailWin
Var etiudaWholeCode
Var etiudaWholeWhy
# Every folder below is removed by the walk that never enters a link (customHeader's ${ETIUDA_REMOVE_TREE}, through
# etiudaRemoveTree): beside a folder a non-administrator may write, or read from HKCU, each may hold one. This compiles the
# walk into the installer as well.
!define ETIUDA_REMOVE_TREE "etiudaRemoveTree"

# THE CLOSE REQUEST (customCheckAppRunning, $R4 "instdir" where $INSTDIR holds the program). A program this run did not
# write, or one a non-administrator may, never runs elevated. The inner instance of an all-users install asks from the
# unelevated instance that started it, as the person whose copy is open (etiudaAsUser): $INSTDIR's program, else the
# copy that person's HKCU names, read there, else the staged one; the copy that runs speaks its own single-instance
# handshake, and the staged one, this build, leaves at once as a first instance (tests/silent-update-desk.js 1152n).
# Unreachable, nothing is asked, and the USERNAME-filtered taskkill and 1618 follow. A run started elevated starts no program
# and leaves the close to that taskkill; the person's own run asks $INSTDIR's program, else the staged one, never HKCU's.
!macro etiudaAskCloseRun
  ${If} $R4 == ""
    ReadRegStr $R9 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $R9 != ""
    ${AndIf} ${FileExists} "$R9\${APP_EXECUTABLE_FILENAME}"
      StrCpy $R4 "$R9\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
  ${EndIf}
  ${If} $R4 == ""
    StrCpy $R4 $R8
  ${EndIf}
  ${If} $R4 != ""
    nsExec::Exec /TIMEOUT=3000 `"$R4" --update-close`
    Pop $R8
  ${EndIf}
  StrCpy $R9 "ran"
!macroend
!macro etiudaAskClose
  ${If} ${UAC_IsInnerInstance}
    Push $R9
    ${If} $R4 == "instdir"
      StrCpy $R4 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
    StrCpy $R8 ""
    ${If} $etiudaStage != ""
    ${AndIf} ${FileExists} "$etiudaStage\${APP_EXECUTABLE_FILENAME}"
      StrCpy $R8 "$etiudaStage\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
    !insertmacro etiudaAsUser etiudaAskCloseRun
    Pop $R9
  ${Else}
    ${IfNot} ${UAC_IsAdmin}
      ${If} $R4 == "instdir"
        nsExec::Exec /TIMEOUT=3000 `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --update-close`
        Pop $R8
      ${Else}
        ${If} $etiudaStage != ""
        ${AndIf} ${FileExists} "$etiudaStage\${APP_EXECUTABLE_FILENAME}"
          nsExec::Exec /TIMEOUT=3000 `"$etiudaStage\${APP_EXECUTABLE_FILENAME}" --update-close`
          Pop $R8
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

# A path's trailing backslashes go: "/D=C:\Apps\Etiuda\" would otherwise stage inside the folder it replaces.
!macro etiudaTrimSlashes VAR
  Push $R9
  ${Do}
    StrCpy $R9 ${VAR} 1 -1
    ${If} $R9 != "\"
    ${AndIf} $R9 != "/"
      ${ExitDo}
    ${EndIf}
    StrCpy ${VAR} ${VAR} -1
  ${Loop}
  Pop $R9
!macroend

# What a failed run says before it ends, where a person is watching: the did-not-finish line, with the exit code. Each step
# that ends a run has its own code, listed in README.md (Installing silently); the detail log names it, and what failed.
!macro etiudaFailBox CODE
  DetailPrint `Setup stopped with code ${CODE}.`
  ${IfNot} ${Silent}
    Push $2
    StrCpy $2 ${CODE}
    MessageBox MB_OK|MB_ICONSTOP "$(etiudaSetupNotFinished)" /SD IDOK
    Pop $2
  ${EndIf}
!macroend

# A FAILED RUN LEAVES A FEW LINES in the temp folder, never beside the installer (which may sit on a read-only share), and a
# run that finishes writes none: the code, what could not be opened or made, Windows' own code where the step has one (a probe of
# the same call; a rename has none to read), and the time.
!define ETIUDA_FAIL_LOG "etiuda-setup-failure.log"
!macro etiudaProbeMake PATH
  Push $R0
  System::Call 'kernel32::CreateDirectoryW(w "${PATH}", p 0) i .R0 ?e'
  Pop $etiudaFailWin
  Pop $R0
!macroend
# Read-only with the share mode FileOpen uses, so it meets the refusal FileOpen met.
!macro etiudaProbeOpen PATH
  Push $R0
  System::Call 'kernel32::CreateFileW(w "${PATH}", i 0x80000000, i 1, p 0, i 3, i 0, p 0) i .R0 ?e'
  Pop $etiudaFailWin
  ${If} $etiudaFailWin == 0
    System::Call 'kernel32::CloseHandle(i R0)'
  ${EndIf}
  Pop $R0
!macroend
!macro etiudaFailLog CODE WHAT WIN
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  Push $R6
  System::Alloc 16
  Pop $R0
  System::Call 'kernel32::GetLocalTime(p R0)'
  System::Call '*$R0(&i2 .R1, &i2 .R2, &i2, &i2 .R3, &i2 .R4, &i2 .R5, &i2 .R6)'
  System::Free $R0
  IntFmt $R2 "%02d" $R2
  IntFmt $R3 "%02d" $R3
  IntFmt $R4 "%02d" $R4
  IntFmt $R5 "%02d" $R5
  IntFmt $R6 "%02d" $R6
  ClearErrors
  FileOpen $R0 "$TEMP\${ETIUDA_FAIL_LOG}" a
  ${IfNot} ${Errors}
    FileSeek $R0 0 END
    FileWrite $R0 "${PRODUCT_NAME} setup stopped$\r$\n"
    FileWrite $R0 "time: $R1-$R2-$R3 $R4:$R5:$R6$\r$\n"
    FileWrite $R0 "code: ${CODE}$\r$\n"
    FileWrite $R0 "step: ${WHAT}$\r$\n"
    FileWrite $R0 "windows: ${WIN}$\r$\n$\r$\n"
    FileClose $R0
  ${EndIf}
  ClearErrors
  Pop $R6
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
!macroend

# THE STAGE'S MARK is its list's own name, written with no count in it as the folder is made; the package's list is copied over it.
!macro etiudaStageMark
  Push $0
  ClearErrors
  FileOpen $0 "$etiudaStage\${ETIUDA_FILES}" w
  ${IfNot} ${Errors}
    FileWrite $0 "[files]$\r$\n"
    FileClose $0
  ${EndIf}
  ClearErrors
  Pop $0
!macroend
# A stage this run made whose removal a held file cut short is marked again, so the next run and the uninstall know it.
!macro etiudaStageLeft
  RMDir "$etiudaStage"
  ${If} ${FileExists} "$etiudaStage\*.*"
  ${AndIfNot} ${FileExists} "$etiudaStage\${ETIUDA_FILES}"
    !insertmacro etiudaStageMark
  ${EndIf}
!macroend

# A run that ends before the swap takes back what it wrote: the staged folder, and the setup copy installApplicationFiles
# left for an updater this product does not have (customInstall takes it back on success). The installed copy is untouched.
!macro etiudaStageAbort
  ${If} $etiudaStage != ""
    SetOutPath $PLUGINSDIR
    !insertmacro etiudaRemoveTree "$etiudaStage"
    !insertmacro etiudaStageLeft
  ${EndIf}
  ${if} $installMode == "all"
    SetShellVarContext current
  ${endif}
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\${UPDATER_CACHE_DIR}"
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}
!macroend

# A RUN NSIS ITSELF ENDS is caught here, its own code logged and left as the exit code: a section aborted (a file NSIS could not
# write, answered Abort) ends 28 in .onInstFailed, boxed here and in the outer copy of an elevated run; Cancel ends 29 in etiudaUserAbort,
# MUI's last call in .onUserAbort, and is the person's choice, boxed nowhere (patch-nsis fix 1). Each stops the turning, takes the stage back.
!macro etiudaCatchAllFunctions
Function .onInstFailed
  ${IfNot} ${Silent}
    Call TurnStill
  ${EndIf}
  !insertmacro etiudaFailLog 28 "an install step failed" "none"
  !insertmacro etiudaStageAbort
  ${If} $etiudaStage != ""
    RMDir "$etiudaStage"
  ${EndIf}
  !insertmacro etiudaFailBox 28
  SetErrorLevel 28 # plant:code-inst-failed
FunctionEnd
Function etiudaUserAbort
  Call TurnStill
  !insertmacro etiudaFailLog 29 "the install was cancelled" "none"
  !insertmacro etiudaStageAbort
  ${If} $etiudaStage != ""
    RMDir "$etiudaStage"
  ${EndIf}
  SetErrorLevel 29 # plant:code-user-abort
FunctionEnd
!macroend

!macro etiudaStageBegin
  Push $0
  # An interactive Update over a folder whose name lacks the product's: electron-builder's instFilesPre (assistedInstaller.nsh)
  # appends "\" and APP_FILENAME, which would nest the new copy inside the older one and leave that one whole. Where $INSTDIR
  # is the registered folder plus that name, holds no program, and the registered folder does, the install goes back into the
  # registered folder, $appExe with it (installSection.nsh set it from the nested path). A silent /D is the deployment tool's
  # own choice, and instFilesPre never ran on it.
  ${IfNot} ${Silent}
    ReadRegStr $0 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
    !insertmacro etiudaTrimSlashes $0
    ${If} $0 != ""
    ${AndIf} $INSTDIR == "$0\${APP_FILENAME}"
    ${AndIfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${AndIf} ${FileExists} "$0\${APP_EXECUTABLE_FILENAME}"
      StrCpy $INSTDIR $0
      StrCpy $appExe "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
  ${EndIf}
  StrCpy $etiudaBase $INSTDIR
  !insertmacro etiudaTrimSlashes $etiudaBase
  StrCpy $etiudaStage ""
  StrCpy $etiudaAside "$etiudaBase${ETIUDA_ASIDE_SUFFIX}"
  StrCpy $etiudaAsideMade "0"
  StrCpy $etiudaRunOld "1"
  StrCpy $etiudaOldDir ""
  StrCpy $etiudaOldUserDir ""
  StrCpy $etiudaDropRoot ""
  # A drive root has no folder beside it, and its uninstall would empty the drive.
  StrLen $0 $etiudaBase
  ${If} $0 < 4
    !insertmacro etiudaFailLog 20 "$INSTDIR is a drive root" "none"
    DetailPrint `Not installing into "$INSTDIR", a drive root.`
    !insertmacro etiudaFailBox 20
    SetErrorLevel 20 # plant:code-drive-root
    Quit
  ${EndIf}
  # A SILENT ALL-USERS RUN NEVER INSTALLS WHERE ORDINARY USERS CAN CHANGE THE FOLDER OR ITS PARENT, or where that cannot be told: the
  # folder page asks a person (shell/installer/allusers-folder.nsh), and a silent run, with nobody to ask, ends 27 before anything moves.
  !ifndef ETIUDA_FOLDER_JUDGE
    !error "etiudaStageBegin needs etiudaFolderJudge: tools/patch-nsis.cjs fix 5b did not insert etiudaFolderCheck before the folder page"
  !endif
  ${If} ${Silent}
  ${AndIf} $installMode == "all"
    Push $etiudaBase
    Call etiudaFolderJudge
    ${If} $etiudaFolderSaid != "0"
      !insertmacro etiudaFailLog 27 "$etiudaBase can be changed by accounts that are not administrators, or its permissions could not be read ($etiudaFolderSaid $etiudaFolderWho$etiudaFolderNote)" "none"
      DetailPrint `Not installing for all users into "$etiudaBase", which accounts that are not administrators can change.`
      SetErrorLevel 27
      Quit
    ${EndIf}
  ${EndIf}
  # A folder by the stage's name without the list every stage holds from its making (etiudaStageMark) is a person's and stays as it is:
  # the stage takes the first numbered name that is free or a run's own. Whatever $etiudaStage names is removed, so it is set only then.
  StrCpy $0 "$etiudaBase${ETIUDA_STAGE_SUFFIX}"
  StrCpy $etiudaMakeTries 0
  ${DoWhile} ${FileExists} "$0"
    ${If} ${FileExists} "$0\${ETIUDA_FILES}"
      ${ExitDo}
    ${EndIf}
    IntOp $etiudaMakeTries $etiudaMakeTries + 1
    StrCpy $0 "$etiudaBase${ETIUDA_STAGE_SUFFIX}.$etiudaMakeTries"
  ${Loop}
  StrCpy $etiudaStage $0
  # A parent this run made, or will make, given to Administrators with the stage once made (etiudaOwnAdmins below). .onInit's
  # SetOutPath $INSTDIR makes it before any hook, so it is told by its creation time, never by whether it exists now.
  ${GetParent} $etiudaBase $etiudaParentMade
  !insertmacro etiudaMadeThisRun $etiudaParentMade
  # Out of the install folder before anything beside it moves: .onInit made it this process's working folder.
  SetOutPath $PLUGINSDIR
  # A swap cut short between its two renames left the older copy aside and no program in its place: it goes back first,
  # tried as the swap's renames are, where the folder is gone or empty (a non-recursive RMDir, so nothing in it is lost).
  # One that cannot go back ends the run 1618 with the copy aside as it was, and the next run tries again. A copy aside kept
  # from an earlier update is cleared by its own list at the swap (etiudaSwap), once this run's stage is known to be whole.
  ${If} ${FileExists} "$etiudaAside\${APP_EXECUTABLE_FILENAME}"
  ${AndIfNot} ${FileExists} "$etiudaBase\${APP_EXECUTABLE_FILENAME}"
    RMDir "$etiudaBase"
    ${IfNot} ${FileExists} "$etiudaBase"
      !insertmacro etiudaRenameRetry "$etiudaAside" "$etiudaBase"
    ${EndIf}
  ${EndIf}
  ${If} ${FileExists} "$etiudaAside\${APP_EXECUTABLE_FILENAME}"
  ${AndIfNot} ${FileExists} "$etiudaBase\${APP_EXECUTABLE_FILENAME}"
    !insertmacro etiudaFailLog 1618 "$etiudaAside could not be moved back to $etiudaBase" "none"
    DetailPrint `The installed copy is in "$etiudaAside" and could not be moved back; it stays there as it was.`
    !insertmacro etiudaFailBox 1618
    SetErrorLevel 1618
    Quit
  ${EndIf}
  # AN INSTALL NEVER REMOVES WHAT IT DID NOT PUT THERE: a folder that holds anything and is no copy of this program (neither
  # its program nor its list) is refused before anything is written, so no later update can set a person's files aside.
  ${If} ${FileExists} "$etiudaBase\*.*"
  ${AndIfNot} ${FileExists} "$etiudaBase\${APP_EXECUTABLE_FILENAME}"
  ${AndIfNot} ${FileExists} "$etiudaBase\${ETIUDA_FILES}"
    Push $1
    Push $2
    StrCpy $2 "empty"
    FindFirst $0 $1 "$etiudaBase\*.*"
    ${DoWhile} $1 != ""
      ${If} $1 != "."
      ${AndIf} $1 != ".."
        StrCpy $2 "theirs"
        ${ExitDo}
      ${EndIf}
      FindNext $0 $1
    ${Loop}
    FindClose $0
    ${If} $2 == "theirs"
      !insertmacro etiudaFailLog 2 "$etiudaBase holds other files" "none"
      DetailPrint `Not installing into "$etiudaBase", which holds other files.`
      ${IfNot} ${Silent}
        MessageBox MB_OK|MB_ICONSTOP "$(etiudaFolderNotOurs)" /SD IDOK
      ${EndIf}
      SetErrorLevel 2
      Quit
    ${EndIf}
    Pop $2
    Pop $1
  ${EndIf}
  # A stage an earlier run left, with a file a scanner still holds, is removed again for up to a minute, 30 tries 2 s apart.
  StrCpy $etiudaMakeTries 0
  ${Do}
    !insertmacro etiudaRemoveTree "$etiudaStage"
    ${IfNot} ${FileExists} "$etiudaStage"
      ${ExitDo}
    ${EndIf}
    IntOp $etiudaMakeTries $etiudaMakeTries + 1 # plant:stage-clear-own-count
    ${If} $etiudaMakeTries >= 30
      ${ExitDo}
    ${EndIf}
    Sleep 2000 # plant:stage-clear-waits
  ${Loop}
  # A stage folder that outlives its removal is another account's, made under a parent anyone may write to and held open: it
  # is never reused and renamed into place with that account's rights. A run's own that a held file kept is marked again for the next.
  ${If} ${FileExists} "$etiudaStage\*.*"
  ${OrIf} ${FileExists} "$etiudaStage"
    !insertmacro etiudaStageLeft
    !insertmacro etiudaFailLog 1618 "$etiudaStage is still there after its removal" "none"
    DetailPrint `"$etiudaStage" is still there after its removal; the installed copy stays as it was.`
    !insertmacro etiudaFailBox 1618
    SetErrorLevel 1618
    Quit
  ${EndIf}
  # A scanner or indexer can hold the parent for a moment: the folder is tried 30 times 2 s apart before the run ends.
  StrCpy $etiudaMakeTries 0
  ${Do}
    ClearErrors
    CreateDirectory "$etiudaStage"
    ${IfNot} ${Errors}
    ${AndIf} ${FileExists} "$etiudaStage\*.*"
      ${ExitDo}
    ${EndIf}
    IntOp $etiudaMakeTries $etiudaMakeTries + 1 # plant:stage-make-own-count
    ${If} $etiudaMakeTries >= 30
      !insertmacro etiudaProbeMake "$etiudaStage"
      !insertmacro etiudaFailLog 21 "cannot make $etiudaStage" "$etiudaFailWin"
      DetailPrint `Cannot write "$etiudaStage" beside the install.`
      !insertmacro etiudaStageAbort
      !insertmacro etiudaFailBox 21
      SetErrorLevel 21 # plant:code-stage-folder
      Quit
    ${EndIf}
    DetailPrint `Cannot write "$etiudaStage" yet; trying again.`
    Sleep 2000 # plant:stage-make-waits
  ${Loop}
  !insertmacro etiudaStageMark
  # AN ALL-USERS INSTALL'S OWN FOLDERS BELONG TO ADMINISTRATORS: an account whose token is not split owns what it makes, and the next
  # update's folder check refuses that owner (allusers-folder.nsh). The stage becomes the install folder; a folder that was there keeps its owner.
  ${If} $installMode == "all"
    !insertmacro etiudaOwnAdmins "$etiudaStage"
    ${If} $etiudaParentMade != ""
      !insertmacro etiudaOwnAdmins "$etiudaParentMade"
    ${EndIf}
  ${EndIf}
  Pop $0
  SetOutPath "$etiudaStage"
!macroend
# VAR, a folder, emptied where it was there before this process started, or its age cannot be read; kept where it is younger or absent.
!macro etiudaMadeThisRun VAR
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  ${If} ${FileExists} "${VAR}\*.*"
    System::Call 'kernel32::GetProcessTimes(p -1, *l .R0, *l .R1, *l .R1, *l .R1) i .R2'
    System::Alloc 36
    Pop $R1
    System::Call 'kernel32::GetFileAttributesExW(w "${VAR}", i 0, p R1) i .R3'
    ${If} $R2 <> 0
    ${AndIf} $R3 <> 0
      # WIN32_FILE_ATTRIBUTE_DATA: the attributes, then the creation time.
      System::Call '*$R1(i, l .R3)'
      System::Int64Op $R3 < $R0
      Pop $R3
    ${Else}
      StrCpy $R3 1
    ${EndIf}
    System::Free $R1
    ${If} $R3 <> 0
      StrCpy ${VAR} ""
    ${EndIf}
  ${EndIf}
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
!macroend
!macro etiudaOwnAdmins PATH
  Push $R0
  Push $R1
  System::Call 'advapi32::ConvertStringSidToSidW(w "S-1-5-32-544", *p .R0) i .R1'
  ${If} $R1 <> 0
    System::Call 'advapi32::SetNamedSecurityInfoW(w "${PATH}", i 1, i 1, p R0, p 0, p 0, p 0) i .R1'
    System::Call 'kernel32::LocalFree(p R0)'
  ${EndIf}
  Pop $R1
  Pop $R0
!macroend

# Nsis7z answers nothing, so the stage counts as whole only with the program, its uninstaller, and every file the package's
# own list names at its size (etiudaStageWhole). What the installer wrote beside them is then added to that list, so the next
# update knows this copy's files from anything else in the folder.
!macro etiudaStageEnd
  Push $0
  Push $1
  SetOutPath $PLUGINSDIR
  RMDir /r "$PLUGINSDIR\7z-out"
  StrCpy $1 "1"
  StrCpy $etiudaWholeCode "22"
  StrCpy $etiudaWholeWhy ""
  ${IfNot} ${FileExists} "$etiudaStage\${APP_EXECUTABLE_FILENAME}"
    StrCpy $1 "0"
    StrCpy $etiudaWholeWhy "${APP_EXECUTABLE_FILENAME} is not there"
  ${EndIf}
  ${IfNot} ${FileExists} "$etiudaStage\${UNINSTALL_FILENAME}"
    StrCpy $1 "0"
    StrCpy $etiudaWholeWhy "${UNINSTALL_FILENAME} is not there"
  ${EndIf}
  # The walk judges only a stage that has its program and uninstaller: it would name a missing program 23 over the 22 set above.
  ${If} $1 == "1" # plant:walk-after-22
    Call etiudaStageWhole
    Pop $0
    ${If} $0 != "1"
      StrCpy $1 "0"
    ${EndIf}
  ${EndIf}
  ${If} $1 != "1"
    StrCpy $etiudaFailWin "none"
    ${If} $etiudaWholeCode == "24"
      !insertmacro etiudaProbeOpen "$etiudaStage\$etiudaWholeFile"
    ${EndIf}
    !insertmacro etiudaFailLog $etiudaWholeCode "$etiudaWholeWhy" "$etiudaFailWin"
    DetailPrint `The files staged in "$etiudaStage" are not complete: $etiudaWholeWhy.`
    !insertmacro etiudaStageAbort
    !insertmacro etiudaFailBox $etiudaWholeCode
    SetErrorLevel $etiudaWholeCode # plant:code-stage-whole
    Quit
  ${EndIf}
  WriteINIStr "$etiudaStage\${ETIUDA_FILES}" files "${ETIUDA_FILES}" "installer"
  WriteINIStr "$etiudaStage\${ETIUDA_FILES}" files "${UNINSTALL_FILENAME}" "installer"
  ${If} ${FileExists} "$etiudaStage\uninstallerIcon.ico"
    WriteINIStr "$etiudaStage\${ETIUDA_FILES}" files "uninstallerIcon.ico" "installer"
  ${EndIf}
  Pop $1
  Pop $0
!macroend

# One folder renamed, tried 30 times 2 s apart as a locked extract is, then Retry or Cancel; $0 answers "moved" or not. The count
# is a variable nothing else writes, so the wait ends at the box, about a minute in, whatever the run's registers hold.
!macro etiudaRenameRetry FROM TO
  StrCpy $etiudaRenameTries 0
  ${Do}
    ClearErrors
    Rename "${FROM}" "${TO}"
    ${IfNot} ${Errors}
      StrCpy $0 "moved"
      ${ExitDo}
    ${EndIf}
    IntOp $etiudaRenameTries $etiudaRenameTries + 1 # plant:rename-own-count
    ${If} $etiudaRenameTries < 30
      Sleep 2000
    ${ElseIf} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY`
      StrCpy $etiudaRenameTries 0
    ${Else}
      StrCpy $0 "stuck"
      ${ExitDo}
    ${EndIf}
  ${Loop}
!macroend

# The app is closed and every file staged. The older copy goes aside whole, the staged folder takes its name, and if that
# will not go the older copy is put back and the run ends 1618, retry later. A folder holding no copy of the program (other
# files, from a /D) has no older version to keep whole, so the staged files are copied into it.
!macro etiudaSwap
  Push $0
  SetOutPath $PLUGINSDIR
  # A copy aside from an earlier update loses what its list names; what is left (a name the person and the newer copy share,
  # a locked file) is kept under a numbered name, so the aside's own name is free for this swap.
  ${If} ${FileExists} "$etiudaAside\*.*"
    !insertmacro etiudaAsideList "$etiudaStage"
    StrCpy $etiudaWalkMode "drop"
    Push ""
    Call etiudaListWalk
    Delete "$etiudaAside\${ETIUDA_FILES}"
    RMDir "$etiudaAside"
    StrCpy $0 0
    ${DoWhile} ${FileExists} "$etiudaAside\*.*"
      IntOp $0 $0 + 1
      ${If} $0 > 9
        !insertmacro etiudaFailLog 1618 "$etiudaAside is still there and could not be kept under another name" "none"
        DetailPrint `"$etiudaAside" is still there and could not be kept under another name; the installed copy stays as it was.`
        !insertmacro etiudaStageAbort
        SetErrorLevel 1618
        Quit
      ${EndIf}
      ${IfNot} ${FileExists} "$etiudaAside.$0\*.*"
        Rename "$etiudaAside" "$etiudaAside.$0"
      ${EndIf}
    ${Loop}
  ${EndIf}
  ${If} ${FileExists} "$etiudaBase\${APP_EXECUTABLE_FILENAME}"
    !insertmacro etiudaRenameRetry "$etiudaBase" "$etiudaAside"
    ${If} $0 != "moved"
      !insertmacro etiudaFailLog 1618 "$etiudaBase is locked" "none"
      DetailPrint `"$etiudaBase" is locked; the installed copy stays as it was.`
      !insertmacro etiudaStageAbort
      SetErrorLevel 1618
      Quit
    ${EndIf}
    StrCpy $etiudaAsideMade "1"
  ${Else}
    RMDir "$etiudaBase"
  ${EndIf}
  ${If} ${FileExists} "$etiudaBase\*.*"
    ClearErrors
    CopyFiles /SILENT "$etiudaStage\*.*" "$etiudaBase"
    ${If} ${Errors}
      # A copy cut short is taken back by the staged names, the walk the older folder's clean-up uses (etiudaDropOldFiles),
      # so the folder keeps what it held besides: never set aside, whose removal would take a person's files with it.
      !insertmacro etiudaFailLog 1618 "cannot copy the staged files into $etiudaBase" "none"
      DetailPrint `Cannot copy the staged files into "$etiudaBase"; what was copied is taken back.`
      StrCpy $etiudaDropList $etiudaStage
      StrCpy $etiudaDropRoot $etiudaBase
      Push ""
      Call etiudaDropOldFiles
      StrCpy $etiudaDropRoot ""
      !insertmacro etiudaStageAbort
      SetErrorLevel 1618
      Quit
    ${EndIf}
    !insertmacro etiudaRemoveTree "$etiudaStage"
    !insertmacro etiudaStageLeft
  ${Else}
    !insertmacro etiudaRenameRetry "$etiudaStage" "$etiudaBase"
    ${If} $0 != "moved"
      ${If} $etiudaAsideMade == "1"
        !insertmacro etiudaRenameRetry "$etiudaAside" "$etiudaBase"
        ${If} $0 != "moved"
          !insertmacro etiudaFailLog 26 "$etiudaAside could not be moved back to $etiudaBase" "none"
          DetailPrint `The installed copy is in "$etiudaAside" and could not be moved back; the next run moves it back first.`
          !insertmacro etiudaStageAbort
          !insertmacro etiudaFailBox 26
          SetErrorLevel 26 # plant:code-moved-back
          Quit
        ${EndIf}
        StrCpy $etiudaAsideMade "0"
      ${EndIf}
      !insertmacro etiudaFailLog 1618 "the staged folder could not take the name $etiudaBase" "none"
      DetailPrint `The staged folder could not take the name "$etiudaBase"; the installed copy stays as it was.`
      !insertmacro etiudaStageAbort
      SetErrorLevel 1618
      Quit
    ${EndIf}
    # THE FOLDER WAS SET ASIDE WHOLE, a person's own files with it: whatever the older copy's list does not name goes back into
    # the folder at once, and the copy aside keeps only its own files until the new copy has started (shell/main.js setAsideDrop).
    ${If} $etiudaAsideMade == "1"
      !insertmacro etiudaAsideList "$etiudaBase"
      StrCpy $etiudaWalkMode "keep"
      Push ""
      Call etiudaListWalk
    ${EndIf}
  ${EndIf}
  # The older copy's uninstaller has nothing left to do where its folder was the one replaced: its registration is the same
  # keys, written over next. It still runs for a copy registered in another folder.
  ReadRegStr $0 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  !insertmacro etiudaTrimSlashes $0
  ${If} $0 == $etiudaBase
    StrCpy $etiudaRunOld "0"
    # Same folder, so every shortcut's target still stands: the person's own, moved, renamed or given a key, are kept
    # (electron-builder's keep-shortcuts branch). A folder that changed has them made again, at the new target.
    StrCpy $keepShortcuts "true"
  ${Else}
    !insertmacro etiudaOldFolder $0 $etiudaOldDir
  ${EndIf}
  # An all-users install also uninstalls this account's per-user copy (installSection.nsh), whose folder is left too.
  ${If} $installMode == "all"
    ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    !insertmacro etiudaTrimSlashes $0
    !insertmacro etiudaOldFolder $0 $etiudaOldUserDir
  ${EndIf}
  Pop $0
!macroend

# An older copy's folder, read before its uninstaller runs, counts only if it holds the program, is no drive root, and is
# neither the new folder nor inside it nor holding it; OUT is left empty otherwise, and nothing there is removed.
!macro etiudaOldFolder DIR OUT
  Push $1
  Push $2
  Push $3
  Push $4
  StrCpy ${OUT} ""
  StrLen $3 ${DIR}
  ${If} $3 >= 4
  ${AndIf} ${FileExists} "${DIR}\${APP_EXECUTABLE_FILENAME}"
    StrCpy $1 "${DIR}\"
    StrCpy $2 "$etiudaBase\"
    StrLen $3 $1
    StrCpy $4 $2 $3
    ${If} $4 != $1
      StrLen $3 $2
      StrCpy $4 $1 $3
      ${If} $4 != $2
        StrCpy ${OUT} ${DIR}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $4
  Pop $3
  Pop $2
  Pop $1
!macroend

# THE LIST A COPY ASIDE IS READ BY: its own, where the install that wrote it recorded one; else, for a copy installed before
# the list existed, the newer copy's in FALLBACK, with Electron's resources and locales trees counted whole as etiudaDropOld does.
!macro etiudaAsideList FALLBACK
  StrCpy $etiudaWalkRoot $etiudaAside
  StrCpy $etiudaWalkIni "$etiudaAside\${ETIUDA_FILES}"
  StrCpy $etiudaWalkWide "0"
  ${IfNot} ${FileExists} $etiudaWalkIni
    StrCpy $etiudaWalkIni "${FALLBACK}\${ETIUDA_FILES}"
    StrCpy $etiudaWalkWide "1"
  ${EndIf}
!macroend

# THE OLDER FOLDER, ONCE THE NEW COPY IS REGISTERED: its list is the files this installer has just written
# ($etiudaDropList, the new folder, walked), and each is deleted in $etiudaDropRoot by the same relative name, once, never
# retried. Folders go only when empty, so a person's own file stays, as does anything locked, and the run still ends 0.
# Electron's resources and locales trees are the one exception, removed whole where the folder still holds the program
# (etiudaDropOld). The same walk takes back a copy cut short (etiudaSwap), its list the stage.
# NO LINK IS ENTERED: the older folder is read from HKCU or is one a non-administrator may write, and Delete through a
# junction deletes in its target. Each folder there is entered only where its attributes say a real folder; a link goes
# as itself, as in ${ETIUDA_REMOVE_TREE}; a root that is itself a link is left whole.
# COMPILED FROM customHeader, NOT WHERE THIS FILE IS READ: electron-builder's !addplugindir comes after this file in its
# script, and makensis 3.12 refuses every later System::Call ("conflicts with a plugin in another directory") once one has
# been compiled before the bundle's own plug-in folder was added again (3.04 did not). Plain jumps, as written for a file
# read before LogicLib.
!macro etiudaDropOldFilesFunction
Function etiudaDropOldFiles
  Exch $R0
  Push $R1
  Push $R2
  Push $R3
  StrCmp $R0 "" 0 etiudaDropOldList
    StrCpy $R3 "$etiudaDropRoot"
    System::Call 'kernel32::GetFileAttributesW(w R3) i .R3'
    IntCmp $R3 -1 etiudaDropOldOut
    IntOp $R3 $R3 & 0x410
    IntCmp $R3 0x10 0 etiudaDropOldOut etiudaDropOldOut
  etiudaDropOldList:
  FindFirst $R1 $R2 "$etiudaDropList$R0\*.*"
  etiudaDropOldNext:
    StrCmp $R2 "" etiudaDropOldDone
    StrCmp $R2 "." etiudaDropOldSkip
    StrCmp $R2 ".." etiudaDropOldSkip
    IfFileExists "$etiudaDropList$R0\$R2\*.*" 0 etiudaDropOldFile
      StrCpy $R3 "$etiudaDropRoot$R0\$R2"
      System::Call 'kernel32::GetFileAttributesW(w R3) i .R3'
      IntCmp $R3 -1 etiudaDropOldSkip
      IntOp $R3 $R3 & 0x410
      IntCmp $R3 0x10 etiudaDropOldDir
      IntCmp $R3 0 etiudaDropOldSkip
        RMDir "$etiudaDropRoot$R0\$R2"
        Delete "$etiudaDropRoot$R0\$R2"
        Goto etiudaDropOldSkip
      etiudaDropOldDir:
      Push "$R0\$R2"
      Call etiudaDropOldFiles
      RMDir "$etiudaDropRoot$R0\$R2"
      Goto etiudaDropOldSkip
    etiudaDropOldFile:
      Delete "$etiudaDropRoot$R0\$R2"
    etiudaDropOldSkip:
      FindNext $R1 $R2
      Goto etiudaDropOldNext
  etiudaDropOldDone:
  FindClose $R1
  etiudaDropOldOut:
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd
!macroend

# TWO WALKS OVER A COPY ASIDE ($etiudaWalkRoot) BY A LIST ($etiudaWalkIni, shell/install-files.cjs): "keep" moves back into
# $etiudaBase every entry the list does not name, a folder holding no listed file whole; "drop" deletes the listed files and the
# folders they leave empty, the list itself left for the caller. Neither enters a link, which no list names, nor touches an
# entry the newer folder already holds.
# $etiudaWalkWide "1" also counts resources and locales whole (etiudaAsideList). Compiled from customHeader, as etiudaDropOldFiles.
!macro etiudaListWalkFunction
Function etiudaListWalk
  Exch $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  Push $R6
  StrCmp $R0 "" 0 etiudaWalkList
    StrCpy $R3 "$etiudaWalkRoot"
    System::Call 'kernel32::GetFileAttributesW(w R3) i .R3'
    IntCmp $R3 -1 etiudaWalkOut
    IntOp $R3 $R3 & 0x410
    IntCmp $R3 0x10 0 etiudaWalkOut etiudaWalkOut
  etiudaWalkList:
  FindFirst $R1 $R2 "$etiudaWalkRoot$R0\*.*"
  etiudaWalkNext:
    StrCmp $R2 "" etiudaWalkDone
    StrCmp $R2 "." etiudaWalkSkip
    StrCmp $R2 ".." etiudaWalkSkip
    StrCpy $R3 "$etiudaWalkRoot$R0\$R2"
    System::Call 'kernel32::GetFileAttributesW(w R3) i .R3'
    IntCmp $R3 -1 etiudaWalkSkip
    StrCpy $R4 "$R0\$R2" "" 1
    StrCpy $R6 ""
    StrCmp $etiudaWalkWide "1" 0 etiudaWalkKind
      StrCmp $R4 "resources" etiudaWalkWideYes
      StrCmp $R4 "locales" etiudaWalkWideYes
      StrCpy $R5 $R4 10
      StrCmp $R5 "resources\" etiudaWalkWideYes
      StrCpy $R5 $R4 8
      StrCmp $R5 "locales\" etiudaWalkWideYes etiudaWalkKind
    etiudaWalkWideYes:
      StrCpy $R6 "wide"
    etiudaWalkKind:
    IntOp $R5 $R3 & 0x400
    IntCmp $R5 0 0 etiudaWalkTheirs etiudaWalkTheirs
    IntOp $R5 $R3 & 0x10
    IntCmp $R5 0 etiudaWalkFile
      ReadINIStr $R5 $etiudaWalkIni "dirs" $R4
      StrCmp $R5 "" 0 etiudaWalkInto
      StrCmp $R6 "wide" etiudaWalkInto etiudaWalkTheirs
    etiudaWalkInto:
      Push "$R0\$R2"
      Call etiudaListWalk
      StrCmp $etiudaWalkMode "drop" 0 etiudaWalkSkip
      RMDir "$etiudaWalkRoot$R0\$R2"
      Goto etiudaWalkSkip
    etiudaWalkFile:
      ReadINIStr $R5 $etiudaWalkIni "files" $R4
      StrCmp $R5 "" 0 etiudaWalkOurs
      StrCmp $R6 "wide" etiudaWalkOurs
      # A copy installed before the list also counts as the program's a .dll, .exe or .pak beside the program, which an older
      # build shipped and the newer list may not name; anything else there is the person's.
      StrCmp $etiudaWalkWide "1" 0 etiudaWalkTheirs
      StrCmp $R0 "" 0 etiudaWalkTheirs
      StrCpy $R5 $R2 "" -4
      StrCmp $R5 ".dll" etiudaWalkOurs
      StrCmp $R5 ".exe" etiudaWalkOurs
      StrCmp $R5 ".pak" etiudaWalkOurs etiudaWalkTheirs
    etiudaWalkOurs:
      StrCmp $etiudaWalkMode "drop" 0 etiudaWalkSkip
      StrCmp $R4 "${ETIUDA_FILES}" etiudaWalkSkip
      Delete "$etiudaWalkRoot$R0\$R2"
      Goto etiudaWalkSkip
    etiudaWalkTheirs:
      StrCmp $etiudaWalkMode "keep" 0 etiudaWalkSkip
      IfFileExists "$etiudaBase$R0\$R2" etiudaWalkSkip
      CreateDirectory "$etiudaBase$R0"
      Rename "$etiudaWalkRoot$R0\$R2" "$etiudaBase$R0\$R2"
    etiudaWalkSkip:
      FindNext $R1 $R2
      Goto etiudaWalkNext
  etiudaWalkDone:
  FindClose $R1
  etiudaWalkOut:
  ClearErrors
  Pop $R6
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd

# THE STAGE IS WHOLE ("1" on the stack, else "0") when its list's count is there, each numbered entry names a listed file, and
# each such file opens at the size listed, a file that will not open tried 30 times 2 s apart. Its model is
# shell/install-files.cjs stageProblems; a "0" leaves its code and cause in $etiudaWholeCode and $etiudaWholeWhy.
Function etiudaStageWhole
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  Push $R6
  Push $R7
  StrCpy $R0 "$etiudaStage\${ETIUDA_FILES}"
  StrCpy $R6 "0"
  ReadINIStr $R1 $R0 "end" "count"
  StrCmp $R1 "" etiudaWholeNoCount
  IntCmp $R1 0 etiudaWholeNoCount etiudaWholeNoCount
  StrCpy $R2 0
  etiudaWholeNext:
    IntCmp $R2 $R1 etiudaWholeYes 0 etiudaWholeYes
    ReadINIStr $R3 $R0 "list" $R2
    StrCmp $R3 "" etiudaWholeNoEntry
    ReadINIStr $R4 $R0 "files" $R3
    StrCmp $R4 "" etiudaWholeNoEntry
    IfFileExists "$etiudaStage\$R3" 0 etiudaWholeGone
    StrCpy $R7 0
    etiudaWholeOpen:
      ClearErrors
      FileOpen $R5 "$etiudaStage\$R3" r
      IfErrors 0 etiudaWholeOpened
      IntOp $R7 $R7 + 1 # plant:whole-own-count
      IntCmp $R7 30 etiudaWholeHeld 0 etiudaWholeHeld
      IntCmp $R7 1 0 etiudaWholeWait etiudaWholeWait
      DetailPrint `"$etiudaStage\$R3" is open elsewhere; trying again.`
      etiudaWholeWait:
      Sleep 2000 # plant:whole-waits
      Goto etiudaWholeOpen
    etiudaWholeOpened:
    FileSeek $R5 0 END $R7
    FileClose $R5
    StrCmp $R7 $R4 0 etiudaWholeSize
    IntOp $R2 $R2 + 1
    Goto etiudaWholeNext
  etiudaWholeYes:
  StrCpy $R6 "1"
  Goto etiudaWholeOut
  etiudaWholeNoCount:
    StrCpy $etiudaWholeCode "23"
    StrCpy $etiudaWholeWhy "$R0 has no count of its files"
    Goto etiudaWholeOut
  etiudaWholeNoEntry:
    StrCpy $etiudaWholeCode "23"
    StrCpy $etiudaWholeWhy "$R0 names no file at entry $R2"
    Goto etiudaWholeOut
  etiudaWholeGone:
    StrCpy $etiudaWholeCode "23"
    StrCpy $etiudaWholeWhy "$R3 is not there"
    Goto etiudaWholeOut
  etiudaWholeHeld:
    StrCpy $etiudaWholeCode "24" # plant:code-held
    StrCpy $etiudaWholeWhy "$R3 stays open elsewhere"
    StrCpy $etiudaWholeFile "$R3"
    Goto etiudaWholeOut
  etiudaWholeSize:
    StrCpy $etiudaWholeCode "25"
    StrCpy $etiudaWholeWhy "$R3 is $R7 bytes, the list says $R4"
  etiudaWholeOut:
  ClearErrors
  StrCpy $R0 $R6
  Pop $R7
  Pop $R6
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Exch $R0
FunctionEnd
!macroend

!macro etiudaDropOld DIR
  ${If} ${DIR} != ""
    Push $0
    StrCpy $etiudaDropList $etiudaBase
    StrCpy $etiudaDropRoot ${DIR}
    # Only a real folder: one that is itself a link would lead every name below it, the two trees included, into its target.
    StrCpy $0 $etiudaDropRoot
    System::Call 'kernel32::GetFileAttributesW(w r0) i .r0'
    IntOp $0 $0 & 0x410
    ${If} $0 = 0x10
      # A file the older version shipped and this one does not would keep resources and locales, and the folder, for ever:
      # the two trees go whole where the folder still holds the program, read before the walk deletes it. The folder itself
      # goes only once empty.
      StrCpy $0 "0"
      ${If} ${FileExists} "$etiudaDropRoot\${APP_EXECUTABLE_FILENAME}"
        StrCpy $0 "1"
      ${EndIf}
      Push ""
      Call etiudaDropOldFiles
      ${If} $0 == "1"
        !insertmacro etiudaRemoveTree "$etiudaDropRoot\resources"
        !insertmacro etiudaRemoveTree "$etiudaDropRoot\locales"
      ${EndIf}
      RMDir "$etiudaDropRoot"
    ${EndIf}
    StrCpy $etiudaDropRoot ""
    Pop $0
  ${EndIf}
  ClearErrors
!macroend

# After the swap an older copy that would not uninstall is noted and the run goes on to register the new one; stopping
# here, as electron-builder does, would leave the new files with neither copy registered.
!macro customUnInstallCheck
  ${If} ${Errors}
    DetailPrint `The older copy's uninstaller could not be started.`
  ${ElseIf} $R0 != 0
    DetailPrint `The older copy's uninstaller ended with $R0.`
  ${EndIf}
  ClearErrors
!macroend
!macro customUnInstallCheckCurrentUser
  !insertmacro customUnInstallCheck
!macroend

# The new copy is registered: an older copy's folder elsewhere loses the program's files. The copy aside stays until the new
# one has started (shell/main.js setAsideDrop), or until the next installer or the uninstaller clears it.
# AN OLDER FOLDER READ FROM HKCU IS EMPTIED ONLY AS THE PERSON (the test architect, on d30e0cbb): the walk reads the folder and
# each entry, not a junction among the folders above it, and etiudaOldFolder compares strings, so "U\j\Etiuda" with j pointing
# at the new install's parent would have an elevated run delete its own fresh copy. In an all-users install the per-user copy's
# folder goes from the unelevated instance (etiudaAsUser), with that person's rights; none reached, it is left as it is, and an
# installer started elevated leaves it to that copy's own uninstaller at the next sign-in (etiudaOldUserCopy). A per-user install
# empties HKCU's folder only when it runs unelevated. HKLM's InstallLocation, which only an administrator writes, keeps its drop. Only the registers cross, so the
# run takes the new folder in $R7 and the older one in $R8.
!macro etiudaDropOldRun
  StrCpy $etiudaBase $R7
  !insertmacro etiudaDropOld $R8
  StrCpy $R9 "ran"
!macroend
!macro etiudaDropAside
  ${If} $installMode == "all"
    !insertmacro etiudaDropOld $etiudaOldDir
    ${If} $etiudaOldUserDir != ""
    ${AndIf} ${UAC_IsInnerInstance}
      Push $R7
      Push $R8
      Push $R9
      StrCpy $R7 $etiudaBase
      StrCpy $R8 $etiudaOldUserDir
      !insertmacro etiudaAsUser etiudaDropOldRun
      Pop $R9
      Pop $R8
      Pop $R7
    ${EndIf}
  ${Else}
    ${IfNot} ${UAC_IsAdmin}
      !insertmacro etiudaDropOld $etiudaOldDir
    ${EndIf}
  ${EndIf}
!macroend
!endif

# RUN AS THE PERSON, from an elevated instance: the macro named by RUN runs in the unelevated instance that started this
# one, and only the registers cross, both ways. $R9 reads "unreached" after unless RUN set it, so a caller can tell that
# nothing ran: no such instance (an installer started elevated has none), or it could not be reached.
!define ETIUDA_AS_USER_N 0
!macro etiudaAsUser RUN
  !define /redef /math ETIUDA_AS_USER_N ${ETIUDA_AS_USER_N} + 1
  StrCpy $R9 "unreached"
  ${If} ${UAC_IsInnerInstance}
    Goto etiudaAsUserCall${ETIUDA_AS_USER_N}
  etiudaAsUserRun${ETIUDA_AS_USER_N}:
    !insertmacro ${RUN}
    Return
  etiudaAsUserCall${ETIUDA_AS_USER_N}:
    !insertmacro UAC_AsUser_Call Label etiudaAsUserRun${ETIUDA_AS_USER_N} ${UAC_SYNCREGISTERS}
  ${EndIf}
!macroend

# A folder removed without entering a link, from anywhere a function may be called: un.etiudaRemoveTree in customHeader.
# The hooks call that function directly.
!macro etiudaRemoveTree FOLDER
  Push `${FOLDER}`
  Call ${ETIUDA_REMOVE_TREE}
!macroend

# A COPY INSTALLED FOR ONE ACCOUNT, met by an all-users install, is removed by its own uninstaller run as that account
# (etiudaAsUser): the file, and the HKCU key naming it, are that account's to write. tools/patch-nsis.cjs inserts this
# where the template ran it elevated. The error flag rides back in $R9; $appExe goes over in $R8.
!macro etiudaOldUserCopyRun
  StrCpy $appExe $R8
  InitPluginsDir
  !insertmacro uninstallOldVersion HKEY_CURRENT_USER
  StrCpy $R9 "ran"
  ${If} ${Errors}
    StrCpy $R9 "failed"
  ${EndIf}
!macroend
!macro etiudaOldUserCopy
  ${If} ${UAC_IsInnerInstance}
    Push $R8
    Push $R9
    StrCpy $R8 $appExe
    !insertmacro etiudaAsUser etiudaOldUserCopyRun
    ${If} $R9 == "unreached"
      Pop $R9
      Pop $R8
    ${Else}
      ClearErrors
      ${If} $R9 == "failed"
        SetErrors
      ${EndIf}
      Pop $R9
      Pop $R8
      !insertmacro handleUninstallResult HKEY_CURRENT_USER
    ${EndIf}
  ${Else}
    # An installer started elevated has no unelevated instance, and this one never runs that file: wherever HKCU names an
    # uninstaller, as uninstallOldVersion would read it, it is left to run as that account at its next sign-in (RunOnce, HKCU's
    # own), with that account's ordinary rights: /currentuser keeps it per-user, so it never elevates; /KEEP_APP_DATA keeps the
    # data the two copies share. The finish page says so.
    Push $R9
    ReadRegStr $R9 HKCU "${UNINSTALL_REGISTRY_KEY}" UninstallString
    !ifdef UNINSTALL_REGISTRY_KEY_2
      ${If} $R9 == ""
        ReadRegStr $R9 HKCU "${UNINSTALL_REGISTRY_KEY_2}" UninstallString
      ${EndIf}
    !endif
    ${If} $R9 != ""
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\RunOnce" "${APP_ID}.per-user-copy" "$R9 /currentuser /S /KEEP_APP_DATA"
      StrCpy $etiudaFinishText "$(etiudaOldCopyGoes)"
    ${EndIf}
    Pop $R9
  ${EndIf}
!macroend

# EVERY OTHER ACCOUNT'S PER-USER COPY is the all-users install's to hand off too, and no elevated run may reach it. Active Setup
# runs this component once per account and build, as that account, before its desktop starts; its HKLM key is the administrator's.
!macro etiudaHandoffSet
  ${If} $installMode == "all"
    WriteRegStr HKLM "${ETIUDA_HANDOFF_KEY}" "" "${PRODUCT_NAME}"
    WriteRegStr HKLM "${ETIUDA_HANDOFF_KEY}" "StubPath" `"$INSTDIR\${UNINSTALL_FILENAME}" /S ${ETIUDA_HANDOFF_SWITCH}=${VERSION}`
    WriteRegStr HKLM "${ETIUDA_HANDOFF_KEY}" "Version" "${ETIUDA_HANDOFF_VERSION}"
    WriteRegDWORD HKLM "${ETIUDA_HANDOFF_KEY}" "IsInstalled" "1"
  ${EndIf}
!macroend
# The all-users uninstall takes the component; an update's install writes its own again after this.
!macro etiudaHandoffClear
  ${If} $installMode == "all"
    DeleteRegKey HKLM "${ETIUDA_HANDOFF_KEY}"
  ${EndIf}
!macroend
# The component's command: the uninstaller reaches this first, silent, before initMultiUser could ask to elevate. It runs the
# account's own per-user uninstaller as etiudaOldUserCopy schedules it, unless that copy is newer than the build the switch names,
# never with administrator rights (HKCU is writable without them), clears that schedule, and quits 0; without the switch it passes.
!macro etiudaHandoffRun
  Push $R0
  Push $R1
  Push $R2
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "${ETIUDA_HANDOFF_SWITCH}=" $R1
  ${IfNot} ${Errors}
    ReadRegStr $R0 HKCU "${UNINSTALL_REGISTRY_KEY}" UninstallString
    ReadRegStr $R2 HKCU "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    !ifdef UNINSTALL_REGISTRY_KEY_2
      ${If} $R0 == ""
        ReadRegStr $R0 HKCU "${UNINSTALL_REGISTRY_KEY_2}" UninstallString
        ReadRegStr $R2 HKCU "${UNINSTALL_REGISTRY_KEY_2}" DisplayVersion
      ${EndIf}
    !endif
    ${If} $R0 != ""
      Push $R2
      Push $R1
      Call un.etiudaVersionNewer
      Pop $R2
    ${EndIf}
    ${If} $R0 != ""
    ${AndIf} $R2 != "newer"
    ${AndIfNot} ${UAC_IsAdmin}
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\RunOnce" "${APP_ID}.per-user-copy"
      Exec `$R0 /currentuser /S /KEEP_APP_DATA`
    ${EndIf}
    SetErrorLevel 0
    Quit
  ${EndIf}
  Pop $R2
  Pop $R1
  Pop $R0
!macroend

# STUDIO'S CUT of this file (installerHooksFrom in its src/engine.mjs) runs from the top to this heading, less each bare
# !ifdef BUILD_UNINSTALLER block outside a macro: the hooks, the swap, the hand-off and their defines reach Studio's build.

# THE TURNING SIDEBAR AND HEADER. Looping frames, one every ${TURN_INTERVAL} ms. Frame 0 is the still
# electron-builder shows from installerSidebar.bmp and installerHeader.bmp. The frames are
# extracted into $PLUGINSDIR\turn from turning.7z at .onInit and un.onInit. One nsDialogs timer,
# NSIS's own, swaps whichever image is on the page: the sidebar on Welcome and Finish, the header
# on an inner page. Leaving a page changes that key, so the count returns to frame 0 and the
# previous page's sequence stops. A page with no image is left on the still. .onGUIEnd removes the timer.
# NO TICK ONCE THE PAGES ARE LEFT: a tick re-enters the script from whatever pumps messages, so every way out stops the timer
# before the first such call: Finish's LEAVE (customFinishPage, customUninstallPage) and Cancel (MUI_CUSTOMFUNCTION_ABORT).
!ifndef BUILD_RESOURCES_DIR
  !define BUILD_RESOURCES_DIR "shell"
!endif
!include "${BUILD_RESOURCES_DIR}\installer\turning.nsh"

# ONE SETUP AT A TIME. electron-builder's guard (installer.nsi) refuses a second copy only on ERROR_ALREADY_EXISTS, and a mutex
# an elevated copy holds answers an unelevated one ERROR_ACCESS_DENIED, which that guard lets through; this refuses on either, as
# the guard does: the running copy brought forward, exit 1618. The inner, elevated half of a run is that run, and is let be.
!macro etiudaOneSetup
  ${IfNot} ${UAC_IsInnerInstance}
    Push $0
    Push $1
    Push $2
    System::Call 'kernel32::CreateMutex(p 0, i 0, t "${APP_GUID}.etiuda-setup") p .r1 ?e'
    Pop $0
    ${If} $0 = 183
    ${OrIf} $0 = 5 # plant:one-setup-denied
      StrLen $0 "$(^SetupCaption)"
      IntOp $0 $0 + 1
      StrCpy $1 ""
      ${Do}
        FindWindow $1 "#32770" "" "" $1
        ${If} $1 == 0
          ${ExitDo}
        ${EndIf}
        System::Call 'user32::GetWindowText(p r1, t .r2, i r0)'
        ${If} $2 == "$(^SetupCaption)"
          System::Call 'user32::SetForegroundWindow(p r1)'
          ${ExitDo}
        ${EndIf}
      ${Loop}
      !insertmacro etiudaFailLog 1618 "another Setup of this product is already running" "none"
      SetErrorLevel 1618
      Quit # plant:one-setup-quits
    ${EndIf}
    Pop $2
    Pop $1
    Pop $0
  ${EndIf}
!macroend

!macro customInit
  StrCpy $etiudaFinishText "$(MUI_TEXT_FINISH_INFO_TEXT)"
  !insertmacro etiudaOneSetup
  # "/D=C:\Apps\Etiuda\" keeps its backslash: GetDParameter (multiUser.nsh) copies it into $INSTDIR past NSIS's own trim, and
  # $appExe, the etiuda: command and InstallLocation would carry "\\", which the uninstaller's compare then misses. Trimmed
  # once here, in .onInit after initMultiUser has read /D, before any page and the install section, silent or not.
  !insertmacro etiudaTrimSlashes $INSTDIR
  ${IfNot} ${Silent}
    ${IfNot} ${UAC_IsInnerInstance}
      Call RecogniseExistingInstallation
    ${EndIf}
    InitPluginsDir
    CreateDirectory "$PLUGINSDIR\turn"
    Push $0
    StrCpy $0 $OUTDIR
    SetOutPath "$PLUGINSDIR\turn"
    File "${BUILD_RESOURCES_DIR}\installer\turning.7z"
    # Nsis7z::Extract answers nothing and sets no error flag; what guards a failed or partial
    # extraction is the FileExists before the timer and before every frame, so the still stays.
    Nsis7z::Extract "$PLUGINSDIR\turn\turning.7z"
    Delete "$PLUGINSDIR\turn\turning.7z"
    SetOutPath "$0"
    Pop $0
  ${EndIf}
!macroend

!macro customUnInit
  # The folder this uninstaller was started from: un.onInit's SetOutPath took it from $INSTDIR, as the restart from the temp folder hands
  # it over (_?=), and initMultiUser has since put the running account's own folder in $INSTDIR. Before any SetOutPath here.
  StrCpy $UninstallerFrom $OUTDIR
  StrCpy $RemoveMyData "0"
  StrCpy $RemoveDataAsked "0"
  # --delete-app-data asks for what the box asks: the data step clears as if it were ticked (customUnInstall), and the page is not shown.
  # Only the switch whole, between spaces and outside quotes: GetOptions would take "--delete-app-data=false" and any longer name for it.
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  ${GetParameters} $R0
  StrCpy $R2 " "
  StrCpy $R3 ""
  unFlagScan:
    StrCmp $R0 "" unFlagDone
    StrCpy $R1 $R0 1
    StrCmp $R1 '"' unFlagQuote
    StrCmp $R3 "in" unFlagNext
    StrCmp $R2 " " unFlagHere
    StrCmp $R2 "$\t" unFlagHere unFlagNext
  unFlagHere:
    StrCpy $R4 $R0 17
    StrCmp $R4 "--delete-app-data" 0 unFlagNext
    StrCpy $R4 $R0 1 17
    StrCmp $R4 "" unFlagSet
    StrCmp $R4 " " unFlagSet
    StrCmp $R4 "$\t" unFlagSet unFlagNext
  unFlagQuote:
    StrCmp $R3 "in" unFlagClose
    StrCpy $R3 "in"
    Goto unFlagNext
  unFlagClose:
    StrCpy $R3 ""
  unFlagNext:
    StrCpy $R2 $R1
    StrCpy $R0 $R0 "" 1
    Goto unFlagScan
  unFlagSet:
    StrCpy $RemoveMyData "1"
    StrCpy $RemoveDataAsked "1"
    Goto unFlagDone
  unFlagDone:
  ClearErrors
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
  ${IfNot} ${Silent}
    InitPluginsDir
    CreateDirectory "$PLUGINSDIR\turn"
    Push $0
    StrCpy $0 $OUTDIR
    SetOutPath "$PLUGINSDIR\turn"
    File "${BUILD_RESOURCES_DIR}\installer\turning.7z"
    # Nsis7z::Extract answers nothing and sets no error flag; what guards a failed or partial
    # extraction is the FileExists before the timer and before every frame, so the still stays.
    Nsis7z::Extract "$PLUGINSDIR\turn\turning.7z"
    Delete "$PLUGINSDIR\turn\turning.7z"
    SetOutPath "$0"
    Pop $0
  ${EndIf}
!macroend

Var TurnFrame
Var TurnKey
Var TurnNext
Var TurnHwnd
Var TurnKind
Var TurnBmp
Var TurnReady
!ifndef BUILD_UNINSTALLER
Var InstalledVersion
Var RecogniseMsg
Var RecogniseAsked
# THE FINISH PAGE'S TEXT, Modern UI's own unless etiudaOldUserCopy left a per-user copy to its next sign-in. With the Run box on
# the page the label is 195 by 40 dialog units, about five lines, so the case's text replaces the whole of it rather than adding.
Var etiudaFinishText
!define MUI_FINISHPAGE_TEXT "$etiudaFinishText"
!endif
# The uninstaller's own: the installer pass never reads them, and makensis's warning 6001 for an unused variable
# is an error in this build. ETIUDA_OWN_DELETE_APP_DATA keeps the template's own reading of --delete-app-data out
# (tools/patch-nsis.cjs): customUnInit reads the flag for Remove my data, and the template's section would take the
# roaming folders as the elevated account.
!ifdef BUILD_UNINSTALLER
Var RemoveMyData
Var RemoveDataBox
!define ETIUDA_OWN_DELETE_APP_DATA
Var UninstallerFrom
# "1" where the command line asked for the removal: the page is then not shown. The box's own answer never skips it.
Var RemoveDataAsked
# The last page's own text, and under it a note where ticked data was kept, or a failed hand-off leaves that unknown.
Var etiudaKeptNote
!define MUI_FINISHPAGE_TEXT "$(MUI_UNTEXT_FINISH_INFO_TEXT)$etiudaKeptNote"
# The folder of Documents that Remove my data left with catalogs in it, "" where none.
Var etiudaKeptFolder
!ifndef ETIUDA_FAIL_LOG
  !define ETIUDA_FAIL_LOG "etiuda-setup-failure.log"
!endif
!endif

# REMOVE MY DATA'S THREE FOLDER NAMES, in the profile $APPDATA names where this runs: everything goes, the licence with it (un.ClearDataFolder).
# Reset's keep list is the other one, on purpose.
!macro etiudaDeskDataClear
  !if "${APP_ID}" == "app.etiuda.desktop"
    Call un.ClearDeskDocs
  !endif
  !ifdef ETIUDA_REMOVE_LICENCE_WITH_DATA
    Push "$APPDATA\${APP_FILENAME}"
    Call un.ClearDataFolder
    !ifdef APP_PRODUCT_FILENAME
      Push "$APPDATA\${APP_PRODUCT_FILENAME}"
      Call un.ClearDataFolder
    !endif
    !ifdef APP_PACKAGE_NAME
      Push "$APPDATA\${APP_PACKAGE_NAME}"
      Call un.ClearDataFolder
    !endif
  !else
    Push "$APPDATA\${APP_FILENAME}"
    Call un.ClearDeskFolder
    !ifdef APP_PRODUCT_FILENAME
      Push "$APPDATA\${APP_PRODUCT_FILENAME}"
      Call un.ClearDeskFolder
    !endif
    !ifdef APP_PACKAGE_NAME
      Push "$APPDATA\${APP_PACKAGE_NAME}"
      Call un.ClearDeskFolder
    !endif
  !endif
!macroend
# Run as the person (etiudaAsUser), the elevated instance's own $APPDATA in $R8: another profile is cleared here and $R9 reads "ran";
# the same profile is left to the elevated instance, which clears it as before. An all-users run's context is put back after, as customUnInstall does.
!macro etiudaDeskDataRun
  ${If} $installMode == "all"
    SetShellVarContext current
  ${EndIf}
  ${If} $APPDATA == $R8
    StrCpy $R9 "same"
  ${Else}
    !insertmacro etiudaDeskDataClear
    StrCpy $R8 $etiudaKeptFolder
    StrCpy $R9 "ran"
  ${EndIf}
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
!macroend

!macro TurnEmit UN
  !ifdef TURN_PFX
    !undef TURN_PFX
  !endif
  !searchreplace TURN_PFX "${UN}" "x" ""

  Function ${TURN_PFX}TurnPrepare
    ${If} $TurnReady == "1"
      Return
    ${EndIf}
    StrCpy $TurnReady "1"
    StrCpy $TurnFrame 0
    StrCpy $TurnKey ""
    StrCpy $TurnNext ""
    StrCpy $TurnHwnd 0
    StrCpy $TurnKind ""
    StrCpy $TurnBmp 0
    ${If} ${FileExists} "$PLUGINSDIR\turn\sidebar-000.bmp"
      Push $0
      GetFunctionAddress $0 ${TURN_PFX}TurnTick
      nsDialogs::CreateTimer $0 ${TURN_INTERVAL}
      Pop $0
    ${EndIf}
  FunctionEnd

  # NO TICK WHILE A SECTION RUNS: NSIS runs the sections on a second thread, and its script engine is not safe on two threads at
  # once (one stack, one set of registers, one plug-in state). The files page stops the timer and shows the still before that
  # thread starts, and the timer starts again only once the work is done (customPageAfterChangeDir, customUninstallPage, below).
  Function ${TURN_PFX}TurnStill
    Push $0
    StrCpy $TurnReady "0"
    GetFunctionAddress $0 ${TURN_PFX}TurnTick
    nsDialogs::KillTimer $0 # plant:turn-still-kills
    Pop $0
    Call ${TURN_PFX}TurnPage
    ${If} $TurnKind != ""
      StrCpy $TurnKey $TurnNext
      StrCpy $TurnFrame 0
      Call ${TURN_PFX}TurnPaint
    ${EndIf}
  FunctionEnd

  Function ${TURN_PFX}TurnResume
    ${If} $TurnReady != "1"
    ${AndIf} ${FileExists} "$PLUGINSDIR\turn\sidebar-000.bmp"
      StrCpy $TurnReady "1"
      Push $0
      GetFunctionAddress $0 ${TURN_PFX}TurnTick
      nsDialogs::CreateTimer $0 ${TURN_INTERVAL}
      Pop $0
    ${EndIf}
  FunctionEnd

  Function ${TURN_PFX}TurnPage
    Push $0
    Push $1
    Push $2
    Push $3
    Push $4
    StrCpy $TurnKind ""
    StrCpy $TurnHwnd 0
    StrCpy $TurnNext ""
    GetDlgItem $0 $HWNDPARENT 1046
    System::Call 'user32::IsWindowVisible(p r0) i.r1'
    ${If} $1 != 0
      StrCpy $TurnKind "h"
      StrCpy $TurnHwnd $0
      GetDlgItem $0 $HWNDPARENT 1037
      System::Call 'user32::GetWindowText(p r0, t.r2, i 220)'
      StrCpy $TurnNext "h:$2"
    ${Else}
      StrCpy $4 $HWNDPARENT
      StrCpy $0 0
      ${Do}
        System::Call 'user32::FindWindowEx(p r4, p r0, t "#32770", p 0) p.r0'
        ${If} $0 == 0
          ${ExitDo}
        ${EndIf}
        StrCpy $1 0
        ${Do}
          System::Call 'user32::FindWindowEx(p r0, p r1, t "Static", p 0) p.r1'
          ${If} $1 == 0
            ${ExitDo}
          ${EndIf}
          System::Call 'user32::GetWindowLong(p r1, i -16) i.r3'
          IntOp $3 $3 & 31
          ${If} $3 == 14
            System::Call 'user32::IsWindowVisible(p r1) i.r3'
            ${If} $3 != 0
              StrCpy $TurnKind "s"
              StrCpy $TurnHwnd $1
              System::Call 'user32::FindWindowEx(p r0, p r1, t "Static", p 0) p.r3'
              System::Call 'user32::GetWindowText(p r3, t.r2, i 220)'
              StrCpy $TurnNext "s:$2"
              ${ExitDo}
            ${EndIf}
          ${EndIf}
        ${Loop}
        ${If} $TurnKind != ""
          ${ExitDo}
        ${EndIf}
      ${Loop}
    ${EndIf}
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  Function ${TURN_PFX}TurnPaint
    Push $0
    Push $1
    Push $2
    Push $3
    Push $4
    Push $5
    Push $6
    Push $R0
    StrCpy $R0 $TurnHwnd
    System::Call 'user32::GetClientRect(pR0,@r0)'
    System::Call '*$0(i,i,i.r1,i.r2)'
    ${If} $1 != 0
    ${AndIf} $2 != 0
      IntFmt $3 "%03d" $TurnFrame
      ${If} $TurnKind == "h"
        StrCpy $4 "$PLUGINSDIR\turn\header-$3.bmp"
      ${Else}
        StrCpy $4 "$PLUGINSDIR\turn\sidebar-$3.bmp"
      ${EndIf}
      ${If} ${FileExists} $4
        System::Call 'user32::LoadImage(p 0, t r4, i 0, i r1, i r2, i 0x10) p.r5'
        ${If} $5 != 0
          SendMessage $TurnHwnd 0x172 0 $5 $6
          ${If} $TurnBmp != 0
          ${AndIf} $6 == $TurnBmp
            StrCpy $1 $TurnBmp
            System::Call 'gdi32::DeleteObject(p r1)'
          ${EndIf}
          StrCpy $TurnBmp $5
        ${EndIf}
      ${EndIf}
    ${EndIf}
    Pop $R0
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  Function ${TURN_PFX}TurnTick
    # A tick already queued when TurnStill ran does nothing.
    ${If} $TurnReady != "1"
      Return # plant:turn-tick-stopped
    ${EndIf}
    Push $0
    Push $1
    Call ${TURN_PFX}TurnPage
    ${If} $TurnKind != ""
      ${If} $TurnNext != $TurnKey
        ${If} $TurnBmp != 0
          StrCpy $1 $TurnBmp
          System::Call 'gdi32::DeleteObject(p r1)'
          StrCpy $TurnBmp 0
        ${EndIf}
        StrCpy $TurnKey $TurnNext
        StrCpy $TurnFrame 0
      ${Else}
        IntOp $TurnFrame $TurnFrame + 1
        ${If} $TurnFrame >= ${TURN_FRAMES}
          StrCpy $TurnFrame 0
        ${EndIf}
      ${EndIf}
      Call ${TURN_PFX}TurnPaint
    ${EndIf}
    Pop $1
    Pop $0
  FunctionEnd

  !if "${TURN_PFX}" == "un."
    Function un.onGUIEnd
  !else
    Function .onGUIEnd
  !endif
    Push $0
    Push $1
    GetFunctionAddress $0 ${TURN_PFX}TurnTick
    nsDialogs::KillTimer $0
    ${If} $TurnBmp != 0
      StrCpy $1 $TurnBmp
      System::Call 'gdi32::DeleteObject(p r1)'
      StrCpy $TurnBmp 0
    ${EndIf}
    Pop $1
    Pop $0
  FunctionEnd
  !undef TURN_PFX
!macroend

# One LangString per language the installer loads, app-builder-lib's bundledLanguages.
# 1045 is Polish. Every other language gets the English, as the licence page does.
# A language added upstream and missing here is warning 6030, and -WX fails the build.
!macro TurnLang ID
  !if ${ID} == 1045
    LangString TurnWelcomeTitle ${ID} "Witamy w Etiudzie Desk"
    LangString TurnWelcomeText ${ID} "Etiuda Desk trzyma odpowiedzi zespołu pod ręką, gotowe do skopiowania do każdej rozmowy z klientem.$\r$\n$\r$\nEtiudę Desk można zainstalować dla tego konta Windows, bez uprawnień administratora w folderze proponowanym przez instalator, albo dla wszystkich użytkowników tego komputera, co ich wymaga. Jeśli Etiuda Desk jest otwarta, instalator najpierw poprosi o jej zamknięcie.$\r$\n$\r$\nAby kontynuować, należy nacisnąć Dalej."
    LangString TurnUnWelcomeTitle ${ID} "Usuwanie: Etiuda Desk"
    LangString TurnUnWelcomeText ${ID} "Program Etiuda Desk zostanie usunięty z tego komputera. Jego dane zostaną zachowane na potrzeby ponownej instalacji, chyba że na następnej stronie zostanie wybrane ich usunięcie.$\r$\n$\r$\nAby kontynuować, należy nacisnąć Dalej."


    !ifndef BUILD_UNINSTALLER
    LangString RecogniseOlderText ${ID} "Na tym komputerze jest już program ${PRODUCT_NAME} w wersji $InstalledVersion, a ten instalator zawiera nowszą wersję ${VERSION}. Zaktualizować do wersji ${VERSION}?$\r$\n$\r$\nDane na tym komputerze i licencja zostają bez zmian."
    LangString RecogniseSameText ${ID} "Na tym komputerze jest już program ${PRODUCT_NAME} w wersji $InstalledVersion, tej samej co w instalatorze. Zainstalować go ponownie?$\r$\n$\r$\nDane na tym komputerze i licencja zostają bez zmian."
    LangString RecogniseNewerText ${ID} "Na tym komputerze jest już program ${PRODUCT_NAME} w wersji $InstalledVersion, nowszej niż wersja ${VERSION} z tego instalatora. Zainstalować w jej miejsce wersję ${VERSION}?$\r$\n$\r$\nDane na tym komputerze i licencja zostają bez zmian."
    LangString RecogniseUnreadableText ${ID} "Na tym komputerze jest już program ${PRODUCT_NAME}, ale nie da się odczytać jego wersji. Zainstalować w jego miejsce wersję ${VERSION}?$\r$\n$\r$\nDane na tym komputerze i licencja zostają bez zmian."
    LangString etiudaOldCopyGoes ${ID} "Program Etiuda Desk jest zainstalowany dla wszystkich użytkowników. Wcześniejsza kopia tylko dla tego konta zostanie usunięta przy jego następnym logowaniu do Windows; dane konta zostają." ; the copywriter's words
    LangString etiudaFolderNotOurs ${ID} "Nie zainstalowano programu Etiuda Desk: w folderze $etiudaBase są już inne pliki. Program instaluje się tylko w pustym folderze albo w miejsce swojej wcześniejszej kopii, więc należy uruchomić instalator ponownie i wybrać inny folder." ; the copywriter's words
    !endif
    LangString etiudaSetupNotFinished ${ID} "Instalacja programu ${PRODUCT_NAME} nie została ukończona. Pomóc może ponowne uruchomienie instalatora; jeśli znów się zatrzyma, ten kod pomoże ustalić przyczynę: $2."

    LangString etiudaUninstallLeft ${ID} "Część plików programu ${PRODUCT_NAME} jest wciąż w użyciu, więc folder $INSTDIR na razie zostaje. Po ponownym uruchomieniu komputera należy jeszcze raz usunąć program ${PRODUCT_NAME} w Ustawieniach systemu Windows." ; placeholder: the copywriter's
    LangString RemoveDataBox ${ID} "Usuń także dane z tego komputera"
    LangString RemoveDataLine ${ID} "Katalogi zapisane w samodzielnie wybranym folderze nie zostaną usunięte."
    LangString etiudaDataKept ${ID} "Dane pozostały na tym komputerze."
    LangString etiudaCatalogsKept ${ID} "W tym folderze mogły pozostać katalogi lub wprowadzone w nich zmiany:" ; the copywriter's words
    LangString etiudaDataKeptOtherAccount ${ID} "Dane pozostały na tym komputerze, ponieważ program odinstalowano z innego konta Windows niż to, które jest zalogowane."
    LangString etiudaDataMayBeKept ${ID} "Dane mogły pozostać na tym komputerze."
  !else
    LangString TurnWelcomeTitle ${ID} "Welcome to Etiuda Desk"
    LangString TurnWelcomeText ${ID} "Etiuda Desk keeps a team's replies at hand, ready to copy into any conversation with a customer.$\r$\n$\r$\nEtiuda Desk can be installed for this Windows account, with no administrator rights in the folder Setup suggests, or for everyone on this computer, which needs them. If Etiuda Desk is open, Setup asks for it to be closed first.$\r$\n$\r$\nPress Next to go on."
    LangString TurnUnWelcomeTitle ${ID} "Removing Etiuda Desk"
    LangString TurnUnWelcomeText ${ID} "This removes Etiuda Desk from this computer. Its data is kept for a later installation, unless its removal is chosen on the next page.$\r$\n$\r$\nPress Next to go on."


    !ifndef BUILD_UNINSTALLER
    LangString RecogniseOlderText ${ID} "${PRODUCT_NAME} $InstalledVersion is installed on this computer, and this installer holds ${VERSION}, which is newer. Update to ${VERSION}?$\r$\n$\r$\nData on this computer and the licence stay as they are."
    LangString RecogniseSameText ${ID} "${PRODUCT_NAME} $InstalledVersion is already installed on this computer, the same version as this installer. Reinstall it?$\r$\n$\r$\nData on this computer and the licence stay as they are."
    LangString RecogniseNewerText ${ID} "${PRODUCT_NAME} $InstalledVersion is installed on this computer, which is newer than this installer's ${VERSION}. Reinstall ${VERSION} in its place?$\r$\n$\r$\nData on this computer and the licence stay as they are."
    LangString RecogniseUnreadableText ${ID} "${PRODUCT_NAME} is already installed on this computer, but its version cannot be read. Reinstall ${VERSION} in its place?$\r$\n$\r$\nData on this computer and the licence stay as they are."
    LangString etiudaOldCopyGoes ${ID} "Etiuda Desk is installed for all users. The copy installed earlier for this account alone is removed at its next Windows sign-in; the account's data stays." ; the copywriter's words
    LangString etiudaFolderNotOurs ${ID} "Etiuda Desk was not installed: $etiudaBase already holds other files. It installs only into an empty folder or over an earlier copy of itself, so run the installer again and choose another folder." ; the copywriter's words
    !endif
    LangString etiudaSetupNotFinished ${ID} "The installation of ${PRODUCT_NAME} did not finish. Running the installer again may help; if it stops again, this code helps find the cause: $2."

    LangString etiudaUninstallLeft ${ID} "Some of ${PRODUCT_NAME}'s files are still in use, so the folder $INSTDIR stays for now. Once the computer has restarted, removing ${PRODUCT_NAME} again in Windows Settings finishes the job." ; placeholder: the copywriter's
    LangString RemoveDataBox ${ID} "Remove my data"
    LangString RemoveDataLine ${ID} "Catalogs in a folder you chose are not removed."
    LangString etiudaDataKept ${ID} "Your data is still on this computer."
    LangString etiudaCatalogsKept ${ID} "Some catalogs, or changes made to them, may still be in this folder:" ; the copywriter's words
    LangString etiudaDataKeptOtherAccount ${ID} "Your data is still on this computer, because the uninstall ran under a different Windows account from the one signed in."
    LangString etiudaDataMayBeKept ${ID} "Your data may still be on this computer."
  !endif
!macroend
!insertmacro TurnLang 1033
!insertmacro TurnLang 1031
!insertmacro TurnLang 1036
!insertmacro TurnLang 3082
!insertmacro TurnLang 2052
!insertmacro TurnLang 1028
!insertmacro TurnLang 1041
!insertmacro TurnLang 1042
!insertmacro TurnLang 1040
!insertmacro TurnLang 1043
!insertmacro TurnLang 1030
!insertmacro TurnLang 1053
!insertmacro TurnLang 1044
!insertmacro TurnLang 1035
!insertmacro TurnLang 1049
!insertmacro TurnLang 2070
!insertmacro TurnLang 1046
!insertmacro TurnLang 1045
!insertmacro TurnLang 1058
!insertmacro TurnLang 1029
!insertmacro TurnLang 1051
!insertmacro TurnLang 1038
!insertmacro TurnLang 1025
!insertmacro TurnLang 1055
!insertmacro TurnLang 1054
!insertmacro TurnLang 1066

!macro customWelcomePage
  !insertmacro TurnEmit "x"
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW TurnWelcomeShow
  !insertmacro MUI_PAGE_WELCOME
  Function TurnWelcomeShow
    SendMessage $mui.WelcomePage.Title ${WM_SETTEXT} 0 "STR:$(TurnWelcomeTitle)"
    SendMessage $mui.WelcomePage.Text ${WM_SETTEXT} 0 "STR:$(TurnWelcomeText)"
  FunctionEnd
!macroend

!macro customUnWelcomePage
  Function un.TurnGuiInit
    Call un.TurnPrepare
  FunctionEnd
  !insertmacro TurnEmit "un."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.TurnUnWelcomeShow
  !insertmacro MUI_UNPAGE_WELCOME
  Function un.TurnUnWelcomeShow
    SendMessage $mui.WelcomePage.Title ${WM_SETTEXT} 0 "STR:$(TurnUnWelcomeTitle)"
    SendMessage $mui.WelcomePage.Text ${WM_SETTEXT} 0 "STR:$(TurnUnWelcomeText)"
  FunctionEnd
  # THE DEFAULT CATALOG FOLDER, by the desk's own Reset (shell/desk-reset.cjs planReset): from Documents\Etiuda\catalogs only the files
  # Reset takes (ownedName: etiuda-ring.json, etiuda-team.json and *.ec of a stem of at most 120, sync.cjs CATALOG_RE), a link among them
  # removed as itself, never a folder; only where no desk file names a catalog folder or a team and neither Etiuda nor catalogs is a
  # link. desks\ stays whole: Reset takes this desk's own folders there by a hash of its keys, which this cannot read. Each folder goes once empty. Only the shipped desk's: a
  # test build shares the folder with it.
  # What stays is logged, catalogs\ with anything in it and desks\ with a desk's own words, and $etiudaKeptFolder takes the one path
  # the last page names: Documents\Etiuda for both.
  !if "${APP_ID}" == "app.etiuda.desktop"
  Function un.ClearDeskDocs
    Push $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    StrCpy $R0 "$DOCUMENTS\Etiuda"
    System::Call 'kernel32::GetFileAttributesW(w R0) i .R1'
    IntCmp $R1 -1 unDocsDone
    IntOp $R1 $R1 & 0x410
    IntCmp $R1 0x10 0 unDocsDone unDocsDone
    StrCpy $R3 "$R0\catalogs"
    System::Call 'kernel32::GetFileAttributesW(w R3) i .R1'
    IntCmp $R1 -1 unDocsLast
    IntOp $R1 $R1 & 0x410
    IntCmp $R1 0x10 0 unDocsDone unDocsDone
    Call un.DeskFolderChosen
    Pop $R2
    StrCmp $R2 "0" 0 unDocsDone
    FindFirst $R4 $R2 "$R3\*.*"
    unDocsEach:
      StrCmp $R2 "" unDocsClose
      StrCmp $R2 "etiuda-ring.json" unDocsOwned
      StrCmp $R2 "etiuda-team.json" unDocsOwned
      StrLen $R1 $R2
      IntCmp $R1 3 unDocsNext unDocsNext
      IntCmp $R1 123 0 0 unDocsNext
      StrCpy $R1 $R2 "" -3
      StrCmp $R1 ".ec" unDocsOwned unDocsNext
    unDocsOwned:
      StrCpy $R5 "$R3\$R2"
      System::Call 'kernel32::GetFileAttributesW(w R5) i .R1'
      IntOp $R1 $R1 & 0x410
      IntCmp $R1 0x10 unDocsNext
      IntCmp $R1 0x410 0 unDocsFile unDocsFile
      RMDir $R5
      Goto unDocsLeft
    unDocsFile:
      Delete $R5
    unDocsLeft:
      IfFileExists $R5 0 unDocsNext
        Push $R5
        Call un.etiudaLeftLog
    unDocsNext:
      FindNext $R4 $R2
      Goto unDocsEach
    unDocsClose:
      FindClose $R4
      RMDir $R3
    unDocsLast:
      RMDir $R0
    unDocsDone:
      StrCpy $R2 ""
      Push "$DOCUMENTS\Etiuda\catalogs"
      Call un.etiudaHolds
      Pop $R1
      StrCmp $R1 "1" 0 unDocsWords
        Push "$DOCUMENTS\Etiuda\catalogs"
        Call un.etiudaKeptLog
        Push "$DOCUMENTS\Etiuda\catalogs"
        Call un.etiudaCatalogIn
        Pop $R1
        StrCmp $R1 "1" 0 unDocsWords
        StrCpy $R2 "$DOCUMENTS\Etiuda\catalogs"
    unDocsWords:
      Call un.DeskWordsLeft
      Pop $R1
      StrCmp $R1 "1" 0 unDocsNamed
      Push "$DOCUMENTS\Etiuda\desks"
      Call un.etiudaKeptLog
      StrCmp $R2 "" 0 unDocsBoth
      StrCpy $R2 "$DOCUMENTS\Etiuda\desks"
      Goto unDocsNamed
    unDocsBoth:
      StrCpy $R2 "$DOCUMENTS\Etiuda"
    unDocsNamed:
      StrCpy $etiudaKeptFolder $R2
      Pop $R5
      Pop $R4
      Pop $R3
      Pop $R2
      Pop $R1
      Pop $R0
  FunctionEnd
  # "1" on the stack where the folder on it is there and holds an entry, or cannot be listed; "0" where it is empty, not there, no
  # folder or a link leading nowhere. A link to a folder is read through, and nothing is changed.
  Function un.etiudaHolds
    Exch $R0
    Push $R1
    Push $R2
    Push $R3
    StrCpy $R3 "0"
    System::Call 'kernel32::GetFileAttributesW(w R0) i .R1'
    IntCmp $R1 -1 unHoldsSaid
    IntOp $R1 $R1 & 0x10
    IntCmp $R1 0 unHoldsSaid
    ClearErrors
    FindFirst $R1 $R2 "$R0\*.*"
    IfErrors unHoldsUnlisted
    unHoldsEach:
      StrCmp $R2 "" unHoldsClose
      StrCmp $R2 "." unHoldsNext
      StrCmp $R2 ".." unHoldsNext
      StrCpy $R3 "1"
      Goto unHoldsClose
    unHoldsNext:
      FindNext $R1 $R2
      Goto unHoldsEach
    unHoldsUnlisted:
      # Opened through its link, a folder that only cannot be listed opens; one that is not there is not found (2 or 3).
      System::Call 'kernel32::CreateFileW(w R0, i 0, i 7, p 0, i 3, i 0x02000000, p 0) i .R2 ?e'
      Pop $R1
      StrCpy $R3 "1"
      StrCmp $R2 "-1" 0 unHoldsOpened
      IntCmp $R1 2 unHoldsNowhere
      IntCmp $R1 3 unHoldsNowhere
      Goto unHoldsSaid
    unHoldsNowhere:
      StrCpy $R3 "0"
      Goto unHoldsSaid
    unHoldsOpened:
      System::Call 'kernel32::CloseHandle(i R2)'
      Goto unHoldsSaid
    unHoldsClose:
      FindClose $R1
    unHoldsSaid:
    StrCpy $R0 $R3
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
  FunctionEnd
  # "1" on the stack where the folder on it holds a catalog (*.ec) itself or in a folder of it, or a folder there cannot be listed;
  # "0" otherwise. A link inside is never entered, nor a folder more than eight deep.
  Var etiudaDepth
  Function un.etiudaCatalogIn
    Exch $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    StrCpy $R3 "0"
    ClearErrors
    FindFirst $R1 $R2 "$R0\*.*"
    IfErrors unCatalogUnlisted
    unCatalogEach:
      StrCmp $R2 "" unCatalogClose
      StrCmp $R2 "." unCatalogNext
      StrCmp $R2 ".." unCatalogNext
      StrCpy $R5 "$R0\$R2"
      System::Call 'kernel32::GetFileAttributesW(w R5) i .R4'
      IntCmp $R4 -1 unCatalogFile
      IntOp $R4 $R4 & 0x410
      IntCmp $R4 0x410 unCatalogNext
      IntCmp $R4 0x10 0 unCatalogFile unCatalogFile
      IntCmp $etiudaDepth 8 unCatalogNext 0 unCatalogNext
      IntOp $etiudaDepth $etiudaDepth + 1
      Push $R5
      Call un.etiudaCatalogIn
      Pop $R3
      IntOp $etiudaDepth $etiudaDepth - 1
      StrCmp $R3 "1" unCatalogClose unCatalogNext
    unCatalogFile:
      StrCpy $R4 $R2 "" -3
      StrCmp $R4 ".ec" 0 unCatalogNext
      StrCpy $R3 "1"
      Goto unCatalogClose
    unCatalogNext:
      FindNext $R1 $R2
      Goto unCatalogEach
    unCatalogUnlisted:
      StrCpy $R3 "1"
      Goto unCatalogSaid
    unCatalogClose:
      FindClose $R1
    unCatalogSaid:
    StrCpy $R0 $R3
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
  FunctionEnd
  # "1" on the stack where a folder of a desk's under Documents\Etiuda\desks holds that person's own words, or cannot be listed: a
  # catalog of the desk's (its changes, replies and notes), so any *.ec but in-use.ec. Its figures, seat and join request are not.
  Function un.DeskWordsLeft
    Push $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    Push $R6
    StrCpy $R0 "$DOCUMENTS\Etiuda\desks"
    StrCpy $R6 "0"
    Push $R0
    Call un.etiudaHolds
    Pop $R4
    StrCmp $R4 "1" 0 unWordsSaid
    ClearErrors
    FindFirst $R1 $R2 "$R0\*.*"
    IfErrors unWordsUnlisted
    unWordsDesk:
      StrCmp $R2 "" unWordsClose
      StrCmp $R2 "." unWordsNextDesk
      StrCmp $R2 ".." unWordsNextDesk
      StrCpy $R3 "$R0\$R2"
      System::Call 'kernel32::GetFileAttributesW(w R3) i .R4'
      IntOp $R4 $R4 & 0x410
      IntCmp $R4 0x10 0 unWordsNextDesk unWordsNextDesk
      ClearErrors
      FindFirst $R4 $R5 "$R3\*.*"
      IfErrors unWordsFound
      unWordsFile:
        StrCmp $R5 "" unWordsFilesDone
        StrCmp $R5 "in-use.ec" unWordsNextFile
        StrCpy $R3 $R5 "" -3
        StrCmp $R3 ".ec" 0 unWordsNextFile
        StrCpy $R6 "1"
        Goto unWordsFilesDone
      unWordsNextFile:
        FindNext $R4 $R5
        Goto unWordsFile
      unWordsFilesDone:
      FindClose $R4
      StrCmp $R6 "1" unWordsClose
    unWordsNextDesk:
      FindNext $R1 $R2
      Goto unWordsDesk
    unWordsFound:
      StrCpy $R6 "1"
      Goto unWordsClose
    unWordsUnlisted:
      StrCpy $R6 "1"
      Goto unWordsSaid
    unWordsClose:
      FindClose $R1
    unWordsSaid:
    StrCpy $R0 $R6
    Pop $R6
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
  FunctionEnd
  # "1" on the stack where a desk file under any of the desk's folder names names a catalog folder (eCatalogFolder), is there
  # and cannot be read, or the search could not run; "0" where none does. Any
  # naming counts as chosen, the default's own path included, so a chosen folder is never taken.
  !define /redef ETIUDA_DESK_FILES `"$APPDATA\${APP_FILENAME}\desk.json" "$APPDATA\${APP_FILENAME}\desk.bak*.json"`
  !ifdef APP_PRODUCT_FILENAME
    !define /redef ETIUDA_DESK_FILES `${ETIUDA_DESK_FILES} "$APPDATA\${APP_PRODUCT_FILENAME}\desk.json" "$APPDATA\${APP_PRODUCT_FILENAME}\desk.bak*.json"`
  !endif
  !ifdef APP_PACKAGE_NAME
    !define /redef ETIUDA_DESK_FILES `${ETIUDA_DESK_FILES} "$APPDATA\${APP_PACKAGE_NAME}\desk.json" "$APPDATA\${APP_PACKAGE_NAME}\desk.bak*.json"`
  !endif
  Function un.DeskFolderChosen
    Push $R0
    Push $R1
    StrCpy $R1 "before"
    unChosenRead:
    Push "$APPDATA\${APP_FILENAME}"
    Push "desk*.json"
    Call un.etiudaAllRead
    Pop $R0
    StrCmp $R0 "read" 0 unChosenYes
    !ifdef APP_PRODUCT_FILENAME
      Push "$APPDATA\${APP_PRODUCT_FILENAME}"
      Push "desk*.json"
      Call un.etiudaAllRead
      Pop $R0
      StrCmp $R0 "read" 0 unChosenYes
    !endif
    !ifdef APP_PACKAGE_NAME
      Push "$APPDATA\${APP_PACKAGE_NAME}"
      Push "desk*.json"
      Call un.etiudaAllRead
      Pop $R0
      StrCmp $R0 "read" 0 unChosenYes
    !endif
    StrCmp $R1 "after" unChosenNo
    nsExec::Exec `"$SYSDIR\findstr.exe" /M /C:eCatalogFolder ${ETIUDA_DESK_FILES}`
    Pop $R0
    StrCmp $R0 "1" 0 unChosenYes
    # A file locked while findstr searched reads "not found" too: the files are looked at again after its answer.
    StrCpy $R1 "after"
    Goto unChosenRead
    unChosenNo:
      StrCpy $R0 "0"
      Goto unChosenSaid
    unChosenYes:
      StrCpy $R0 "1"
    unChosenSaid:
    Pop $R1
    Exch $R0
  FunctionEnd
  # "unread" on the stack where a file the mask finds in the folder is there and cannot be opened (locked, or barred to this account),
  # which findstr would answer as not found; "read" otherwise. Pushed: the folder, then the mask.
  Function un.etiudaAllRead
    Exch $R1
    Exch
    Exch $R0
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    StrCpy $R4 "read"
    FindFirst $R2 $R3 "$R0\$R1"
    unAllReadEach:
      StrCmp $R3 "" unAllReadDone
      ClearErrors
      FileOpen $R5 "$R0\$R3" r
      IfErrors 0 unAllReadClose
    StrCpy $R4 "unread"
      Goto unAllReadNext
    unAllReadClose:
      FileClose $R5
    unAllReadNext:
      FindNext $R2 $R3
      Goto unAllReadEach
    unAllReadDone:
    FindClose $R2
    StrCpy $R1 $R4
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R0
    Exch $R1
  FunctionEnd
  !endif
  # A PER-USER COPY'S DATA IS ITS OWN ACCOUNT'S: where the folder this uninstaller was started from ($UninstallerFrom) is not the one the
  # running account's own registration names (another account's copy, or no registration), the data step clears nothing and names it.
  # Never $INSTDIR, which the template fills from that same registration. The step's "1" or "0" pushed; the same, or "0", on the stack after.
  Function un.etiudaOwnInstall
    Exch $R0
    Push $R1
    Push $R2
    StrCmp $R0 "1" 0 unOwnDone
    ReadRegStr $R1 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ClearErrors
    StrCpy $R2 $UninstallerFrom
    unOwnTrimKept:
      StrCpy $R0 $R1 1 -1
      StrCmp $R0 "\" 0 unOwnTrimFrom
      StrCpy $R1 $R1 -1
      Goto unOwnTrimKept
    unOwnTrimFrom:
      StrCpy $R0 $R2 1 -1
      StrCmp $R0 "\" 0 unOwnCompare
      StrCpy $R2 $R2 -1
      Goto unOwnTrimFrom
    unOwnCompare:
    StrCpy $R0 "1"
    StrCmp $R1 "" unOwnNot
    StrCmp $R1 $R2 unOwnDone
    unOwnNot:
    StrCpy $R0 "0"
    Push "the data of the Windows account this copy was installed for"
    Call un.etiudaKeptLog
    StrCpy $etiudaKeptNote "$\r$\n$\r$\n$(etiudaDataKept)"
    unOwnDone:
    Pop $R2
    Pop $R1
    Exch $R0
  FunctionEnd
  # AN ALL-USERS UNINSTALL STARTED ALREADY ELEVATED has no instance of the person's and may run as another account than theirs (a password
  # typed for "Run as administrator", a deployment tool). The step's "1" or "0" pushed; "0", named, unless this process's account is the one
  # its Windows session is logged on as. No answer reads as another. An instance the person's own started hands the step to theirs.
  # Both names are DOMAIN\user: GetUserNameExW's format 2, and the session's info classes 7 and 5.
  Function un.etiudaOwnSession
    Exch $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    Push $R6
    StrCmp $R0 "1" 0 unSessionDone
    ${If} ${UAC_IsInnerInstance}
      Goto unSessionDone
    ${EndIf}
    StrCpy $R1 ""
    System::Call 'secur32::GetUserNameExW(i 2, w .R1, *i ${NSIS_MAX_STRLEN})'
    StrCpy $R2 ""
    System::Call 'wtsapi32::WTSQuerySessionInformationW(p 0, i -1, i 7, *p .R4, *i .R5) i .R6'
    IntCmp $R6 0 unSessionUser
    System::Call 'kernel32::lstrcpynW(w .R2, p R4, i ${NSIS_MAX_STRLEN}) p'
    System::Call 'wtsapi32::WTSFreeMemory(p R4)'
  unSessionUser:
    StrCpy $R3 ""
    System::Call 'wtsapi32::WTSQuerySessionInformationW(p 0, i -1, i 5, *p .R4, *i .R5) i .R6'
    IntCmp $R6 0 unSessionAsked
    System::Call 'kernel32::lstrcpynW(w .R3, p R4, i ${NSIS_MAX_STRLEN}) p'
    System::Call 'wtsapi32::WTSFreeMemory(p R4)'
  unSessionAsked:
    # Another account is known only where all three answers came and they differ; any one empty is no answer.
    StrCmp $R1 "" unSessionUnknown
    StrCmp $R2 "" unSessionUnknown
    StrCmp $R3 "" unSessionUnknown
    StrCmp $R1 "$R2\$R3" unSessionDone
    StrCpy $etiudaKeptNote "$\r$\n$\r$\n$(etiudaDataKeptOtherAccount)"
    Goto unSessionNot
  unSessionUnknown:
    StrCpy $etiudaKeptNote "$\r$\n$\r$\n$(etiudaDataKept)"
  unSessionNot:
    StrCpy $R0 "0"
    Push "the data of the account running this uninstall, which may not be the one signed in here"
    Call un.etiudaKeptLog
  unSessionDone:
    Pop $R6
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
  FunctionEnd
  # WHAT REMOVE MY DATA LEFT is named in the failure log (etiudaFailLog's file, in the temp folder of the account that ran the
  # removal), the entry on the stack, one block an entry: what it could not remove, or what it kept on purpose.
  Function un.etiudaLeftLog
    Exch $R0
    Push "step: $R0 could not be removed"
    Call un.etiudaLogLine
    Pop $R0
  FunctionEnd
  Function un.etiudaKeptLog
    Exch $R0
    Push "was kept: $R0"
    Call un.etiudaLogLine
    Pop $R0
  FunctionEnd
  Function un.etiudaLogLine
    Exch $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    Push $R6
    Push $R7
    System::Alloc 16
    Pop $R7
    System::Call 'kernel32::GetLocalTime(p R7)'
    System::Call '*$R7(&i2 .R1, &i2 .R2, &i2, &i2 .R3, &i2 .R4, &i2 .R5, &i2 .R6)'
    System::Free $R7
    IntFmt $R2 "%02d" $R2
    IntFmt $R3 "%02d" $R3
    IntFmt $R4 "%02d" $R4
    IntFmt $R5 "%02d" $R5
    IntFmt $R6 "%02d" $R6
    ClearErrors
    FileOpen $R7 "$TEMP\${ETIUDA_FAIL_LOG}" a
    IfErrors unLeftLogDone
      FileSeek $R7 0 END
      FileWrite $R7 "${PRODUCT_NAME} uninstall left data$\r$\n"
      FileWrite $R7 "time: $R1-$R2-$R3 $R4:$R5:$R6$\r$\n"
      FileWrite $R7 "code: 0$\r$\n"
      FileWrite $R7 "$R0$\r$\n"
      FileWrite $R7 "windows: none$\r$\n$\r$\n"
      FileClose $R7
    unLeftLogDone:
    ClearErrors
    Pop $R7
    Pop $R6
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Pop $R0
  FunctionEnd
  # Leaves the two licence files and the folder. Used only when the licence switch (ETIUDA_REMOVE_LICENCE_WITH_DATA)
  # is commented out; while it is defined nothing calls this, and makensis's warning 6010 for an unreferenced
  # function is an error in this build, so the function is compiled only when it is called.
  !ifndef ETIUDA_REMOVE_LICENCE_WITH_DATA
  Function un.ClearDeskFolder
    Exch $R0
    Push $R1
    Push $R2
    # A folder only, never a link to one (un.etiudaRemoveTree).
    System::Call 'kernel32::GetFileAttributesW(w R0) i .R1'
    IntCmp $R1 -1 unClearDeskDone
    IntOp $R1 $R1 & 0x410
    IntCmp $R1 0x10 0 unClearDeskDone unClearDeskDone
    FindFirst $R1 $R2 "$R0\*.*"
    unClearDeskLoop:
      StrCmp $R2 "" unClearDeskClose
      StrCmp $R2 "." unClearDeskNext
      StrCmp $R2 ".." unClearDeskNext
      StrCmp $R2 "etiuda-license.js" unClearDeskNext
      StrCmp $R2 "etiuda-revoked.json" unClearDeskNext
      Push "$R0\$R2"
      Call un.etiudaRemoveTree
      IfFileExists "$R0\$R2" 0 unClearDeskNext
        Push "$R0\$R2"
        Call un.etiudaLeftLog
      unClearDeskNext:
        FindNext $R1 $R2
        Goto unClearDeskLoop
    unClearDeskClose:
      FindClose $R1
    unClearDeskDone:
      Pop $R2
      Pop $R1
      Pop $R0
  FunctionEnd
  !endif
  # EVERYTHING GOES, the licence, a relay team's mirror (relay) and the kept editions (catalog-history) with it, then the folder. What
  # the walk could not take is named in the failure log (un.etiudaLeftLog) and the uninstall goes on. A data folder that is itself a
  # link goes as itself (un.etiudaRemoveTree). Compiled only where the licence switch calls it, as above.
  !ifdef ETIUDA_REMOVE_LICENCE_WITH_DATA
  Function un.ClearDataFolder
    Exch $R0
    Push $R1
    Push $R2
    System::Call 'kernel32::GetFileAttributesW(w R0) i .R1'
    IntCmp $R1 -1 unClearDataDone
    IntOp $R1 $R1 & 0x410
    IntCmp $R1 0x10 unClearDataWalk
      Push $R0
      Call un.etiudaRemoveTree
      IfFileExists $R0 0 unClearDataDone
        Push $R0
        Call un.etiudaLeftLog
      Goto unClearDataDone
    unClearDataWalk:
    FindFirst $R1 $R2 "$R0\*.*"
    unClearDataLoop:
      StrCmp $R2 "" unClearDataClose
      StrCmp $R2 "." unClearDataNext
      StrCmp $R2 ".." unClearDataNext
      Push "$R0\$R2"
      Call un.etiudaRemoveTree
      IfFileExists "$R0\$R2" 0 unClearDataNext
        Push "$R0\$R2"
        Call un.etiudaLeftLog
      unClearDataNext:
        FindNext $R1 $R2
        Goto unClearDataLoop
    unClearDataClose:
      FindClose $R1
      RMDir $R0
    unClearDataDone:
      Pop $R2
      Pop $R1
      Pop $R0
  FunctionEnd
  !endif
  Function un.RemoveDataCreate
    ${If} ${Silent}
      Abort
    ${EndIf}
    ${If} $RemoveDataAsked == "1"
      Abort
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "$(TurnUnWelcomeTitle)" "$(RemoveDataBox)"
    nsDialogs::Create 1018
    Pop $0
    ${NSD_CreateCheckbox} 0 0 100% 12u "$(RemoveDataBox)"
    Pop $RemoveDataBox
    # Shown again after Back, the box stands as it was last left.
    ${If} $RemoveMyData == "1"
      ${NSD_Check} $RemoveDataBox
    ${EndIf}
    ${NSD_CreateLabel} 0 18u 100% 60u "$(RemoveDataLine)"
    Pop $0
    ${NSD_OnBack} un.RemoveDataRead
    nsDialogs::Show
  FunctionEnd
  Function un.RemoveDataRead
    Push $0
    ${NSD_GetState} $RemoveDataBox $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $RemoveMyData "1"
    ${Else}
      StrCpy $RemoveMyData "0"
    ${EndIf}
    Pop $0
  FunctionEnd
  Function un.RemoveDataLeave
    Call un.RemoveDataRead
    # The last page before the uninstall's files page, which the template's install-mode page (a custom page, no section) alone
    # stands between: the turning stops here, as the installer's does on its files page.
    Call un.TurnStill # plant:turn-unfiles-still
  FunctionEnd
  UninstPage custom un.RemoveDataCreate un.RemoveDataLeave
!macroend

# THE FILES PAGE RUNS WITH THE TURNING STILL (TurnStill, in TurnEmit). electron-builder inserts the first macro straight before
# MUI_PAGE_INSTFILES and the second between MUI_UNPAGE_INSTFILES and MUI_UNPAGE_FINISH, so each define is that page's own.
!macro customPageAfterChangeDir
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW TurnStill # plant:turn-files-still
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE TurnResume # plant:turn-files-resume
!macroend
!macro customUninstallPage
  # A folder's path in the note wraps inside its label and an & in it shows: SS_EDITCONTROL and SS_NOPREFIX on the page's statics.
  Function un.etiudaFinishShow
    Push $0
    Push $1
    StrCpy $0 0
    unShowPage:
      FindWindow $0 "#32770" "" $HWNDPARENT $0
      IntCmp $0 0 unShowDone
      StrCpy $1 0
    unShowStatic:
      FindWindow $1 "Static" "" $0 $1
      IntCmp $1 0 unShowPage
      ${NSD_AddStyle} $1 0x2080
      Goto unShowStatic
    unShowDone:
    Pop $1
    Pop $0
    Call un.TurnResume # plant:turn-unfinish-resume
  FunctionEnd
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.etiudaFinishShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.TurnStill # plant:turn-unfinish-still
!macroend
# THE INSTALLER'S FINISH PAGE IS THE TEMPLATE'S OWN, line for line (tests/install-plan-selftest.js 18b holds the copy), with a
# LEAVE that stops the turning: MUI calls the LEAVE before the Run step, StartApp.
!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd

    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !endif
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE TurnStill # plant:turn-finish-still
  !insertmacro MUI_PAGE_FINISH
!macroend

# The folder page's warning for an all-users install into a folder ordinary users can change: its macros only, which
# tools/patch-nsis.cjs (fix 5b) inserts before the page.
!include /CHARSET=UTF8 "${BUILD_RESOURCES_DIR}\installer\allusers-folder.nsh"
