//go:build !windows

package speech

import "os/exec"

func configureIndexProcess(*exec.Cmd) {}
