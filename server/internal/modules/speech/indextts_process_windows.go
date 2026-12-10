package speech

import (
	"os/exec"
	"syscall"
)

func configureIndexProcess(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x08000000}
}
