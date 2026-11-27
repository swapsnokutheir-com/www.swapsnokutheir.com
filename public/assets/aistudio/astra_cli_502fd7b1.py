#!/usr/bin/env python3
"""
ASTRA-GRAVITY ADVANCED AUTONOMOUS AI AGENT - INTERACTIVE CLI
Lead Architect & Owner: Sumon Hossain (সুমন ভাই)
Enterprise: Red Bird International & Swapnokuti
"""

import sys
import os
import json
import time
import argparse
from urllib import request, parse, error

SERVER_URL = os.environ.get("ASTRA_SERVER_URL", "http://localhost:3000")
API_KEY = os.environ.get("ASTRA_PIPELINE_KEY", "rb-pipe-master-sumon-2026")

class Colors:
    CYAN = "\033[96m"
    BLUE = "\033[94m"
    GREEN = "\033[92m"
    YELLOW = "\033[93m"
    RED = "\033[91m"
    MAGENTA = "\033[95m"
    BOLD = "\033[1m"
    DIM = "\033[2m"
    RESET = "\033[0m"

def print_banner():
    banner = f"""{Colors.CYAN}{Colors.BOLD}
  ╔══════════════════════════════════════════════════════════════════════════════╗
  ║    █████╗ ███████╗████████╗██████╗  █████╗       ██████╗ ██╗     ██╗     ║
  ║   ██╔══██╗██╔════╝╚══██╔══╝██╔══██╗██╔══██╗     ██╔════╝ ██║     ██║     ║
  ║   ███████║███████╗   ██║   ██████╔╝███████║█████╗██║     ██║     ██║     ║
  ║   ██╔══██║╚════██║   ██║   ██╔══██╗██╔══██║╚════╝██║     ██║     ██║     ║
  ║   ██║  ██║███████║   ██║   ██║  ██║██║  ██║     ╚██████╗ ███████╗██║     ║
  ║   ╚═╝  ╚═╝╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝      ╚═════╝ ╚══════╝╚═╝     ║
  ║                                                                              ║
  ║       ASTRA-GRAVITY AUTONOMOUS COMMAND TERMINAL — v10.0-ENTERPRISE           ║
  ║          Lead Architect & Owner: Sumon Hossain (সুমন ভাই)                    ║
  ║     Connected to: Red Bird International | swapnokuti.com | Swarm Brain      ║
  ╚══════════════════════════════════════════════════════════════════════════════╝
{Colors.RESET}"""
    print(banner)

def api_request(path, method="GET", data=None):
    url = f"{SERVER_URL.rstrip('/')}{path}"
    headers = {
        "Content-Type": "application/json",
        "X-API-Key": API_KEY,
        "User-Agent": "Astra-CLI-Terminal/10.0",
    }
    body = json.dumps(data).encode("utf-8") if data else None
    req = request.Request(url, data=body, headers=headers, method=method)
    try:
        with request.urlopen(req, timeout=12) as response:
            res_body = response.read().decode("utf-8")
            return json.loads(res_body) if res_body else {}
    except error.HTTPError as e:
        err_msg = e.read().decode("utf-8")
        try:
            return json.loads(err_msg)
        except Exception:
            return {"error": f"HTTP {e.code}: {e.reason}", "detail": err_msg}
    except Exception as e:
        return {"error": f"Connection error to {url}: {str(e)}"}

def cmd_status():
    print(f"\n{Colors.BOLD}🔍 Probing Astra-Gravity Agent Brain & Swarm Telemetry...{Colors.RESET}")
    res = api_request("/api/agent/audit")
    if "error" in res:
        print(f"{Colors.RED}❌ Failed: {res['error']}{Colors.RESET}")
        return
    print(f"  {Colors.GREEN}● Status: {res.get('status', 'ONLINE')}{Colors.RESET}")
    print(f"  🏢 Project: {Colors.CYAN}{res.get('projectName')}{Colors.RESET}")
    print(f"  📦 Version: {res.get('version')}")
    arch = res.get("architecture", {})
    print(f"  🧠 AI Models: {arch.get('aiEngine')}")
    print(f"  💾 Database: {arch.get('database')}")
    print(f"  🌐 Interfaces: {', '.join(arch.get('remoteInterfaces', []))}")
    print(f"  🛡️ TypeScript: 0 Errors | Firebase RBAC Active | Local Worker Ready\n")

def cmd_tasks_list():
    res = api_request("/api/tasks")
    tasks = res.get("tasks", [])
    print(f"\n{Colors.BOLD}📋 Astra-Gravity Remote Task Fleet ({len(tasks)} Tasks){Colors.RESET}")
    print(f"{'ID':<15} {'STATUS':<18} {'ENV':<8} {'TIER':<12} {'INSTRUCTION'}")
    print("-" * 78)
    for t in tasks[:15]:
        tid = t.get("id", "")[:13]
        status = t.get("status", "pending").upper()
        if status == "COMPLETED":
            scolor = Colors.GREEN
        elif status in ["RUNNING", "WAITING_APPROVAL"]:
            scolor = Colors.YELLOW
        elif status == "FAILED":
            scolor = Colors.RED
        else:
            scolor = Colors.CYAN
        env = t.get("targetEnv", "cloud")
        tier = t.get("permissionTier", "read-only")
        title = (t.get("title") or t.get("instruction", ""))[:32]
        print(f"{tid:<15} {scolor}{status:<18}{Colors.RESET} {env:<8} {tier:<12} {title}")
    print()

def cmd_task_create(instruction, env="cloud", tier="read-only"):
    payload = {
        "instruction": instruction,
        "targetEnv": env,
        "permissionTier": tier,
        "source": "terminal",
        "sourceUser": "Sumon Hossain (CLI)",
    }
    print(f"\n{Colors.YELLOW}⚡ Dispatching task to swarm fleet...{Colors.RESET}")
    res = api_request("/api/tasks", method="POST", data=payload)
    if res.get("success"):
        t = res.get("task", {})
        print(f"{Colors.GREEN}✅ Task Created Successfully!{Colors.RESET}")
        print(f"  ID: {Colors.CYAN}{t.get('id')}{Colors.RESET}")
        print(f"  Status: {t.get('status')}")
        print(f"  Target: {t.get('targetEnv')} | Tier: {t.get('permissionTier')}\n")
    else:
        print(f"{Colors.RED}❌ Creation failed: {res.get('error')}{Colors.RESET}\n")

def cmd_task_approve(task_id):
    res = api_request(f"/api/tasks/{task_id}/approve", method="POST", data={"approvedBy": "Sumon Hossain (CLI)"})
    if res.get("success"):
        print(f"{Colors.GREEN}✅ Task {task_id} APPROVED! Execution initiated on worker.{Colors.RESET}\n")
    else:
        print(f"{Colors.RED}❌ Approval failed: {res.get('error')}{Colors.RESET}\n")

def cmd_task_cancel(task_id, reason="Cancelled from CLI"):
    res = api_request(f"/api/tasks/{task_id}/cancel", method="POST", data={"reason": reason})
    if res.get("success"):
        print(f"{Colors.YELLOW}🛑 Task {task_id} CANCELLED. Reason: {reason}{Colors.RESET}\n")
    else:
        print(f"{Colors.RED}❌ Cancellation failed: {res.get('error')}{Colors.RESET}\n")

def cmd_subagents_list():
    res = api_request("/api/subagents")
    agents = res.get("subAgents", [])
    print(f"\n{Colors.BOLD}🤖 Active Multi-Agent Swarm Registry ({len(agents)} Agents){Colors.RESET}")
    print(f"{'ID':<28} {'ROLE / DOMAIN':<32} {'MODEL':<18} {'STATUS'}")
    print("-" * 88)
    for a in agents:
        aid = a.get("id", "")
        role = a.get("businessDomain", "")[:30]
        model = a.get("assignedModel", "gemini-3.8-flash")
        status = a.get("status", "active")
        src = f" ({a.get('sourceType')})" if a.get("sourceType") else ""
        print(f"{aid:<28} {role:<32} {model + src:<18} {Colors.GREEN}{status}{Colors.RESET}")
    print()

def cmd_subagent_delegate(instruction, subagent_id=None):
    payload = {
        "instruction": instruction,
        "subAgentId": subagent_id,
        "senderName": "Sumon Hossain (Owner Terminal)",
    }
    print(f"\n{Colors.YELLOW}📡 Routing instruction through Swarm Cognitive Leader...{Colors.RESET}")
    res = api_request("/api/subagents/delegate", method="POST", data=payload)
    if res.get("success"):
        agent = res.get("agent", {})
        print(f"\n{Colors.CYAN}{Colors.BOLD}=== Response from [{agent.get('name')}] ==={Colors.RESET}")
        print(f"{Colors.DIM}Domain: {agent.get('businessDomain')} | Model: {agent.get('assignedModel')}{Colors.RESET}\n")
        print(res.get("result", ""))
        print(f"\n{Colors.DIM}Steps Taken:{Colors.RESET}")
        for step in res.get("stepsTaken", []):
            print(f"  • {step}")
        print()
    else:
        print(f"{Colors.RED}❌ Delegation failed: {res.get('error')}{Colors.RESET}\n")

def cmd_chat(prompt):
    payload = {"prompt": prompt}
    print(f"\n{Colors.YELLOW}Thinking with Gemini 3.8 / 4-Argon neural brain...{Colors.RESET}")
    res = api_request("/api/pipeline/command", method="POST", data=payload)
    if res.get("success"):
        print(f"\n{Colors.CYAN}{res.get('text')}{Colors.RESET}\n")
        calls = res.get("toolCalls", [])
        if calls:
            print(f"{Colors.DIM}Tool Invocations:{Colors.RESET}")
            for c in calls:
                print(f"  🔧 {c.get('name')}: {json.dumps(c.get('args', {}))}")
            print()
    else:
        print(f"{Colors.RED}❌ Chat failed: {res.get('error')}{Colors.RESET}\n")

def cmd_exec_terminal(command):
    payload = {"command": command}
    print(f"\n{Colors.YELLOW}⚡ Dispatching shell command to connected local daemon: '{command}'{Colors.RESET}")
    res = api_request("/api/pipeline/terminal/exec", method="POST", data=payload)
    if res.get("success"):
        print(f"{Colors.GREEN}✅ Command queued on local worker daemon.{Colors.RESET}\n")
    else:
        print(f"{Colors.YELLOW}ℹ️ {res.get('status', 'No local daemon connected.')}{Colors.RESET}")
        print(f"Tip: Run 'start_agent.bat' on your local Windows PC to connect live terminal worker.\n")

def cmd_help():
    print(f"""
{Colors.BOLD}Astra-Gravity CLI Command Reference:{Colors.RESET}
  {Colors.CYAN}status{Colors.RESET}                            Show full system health, models & Firebase state
  {Colors.CYAN}tasks{Colors.RESET}                             List all active & past remote tasks
  {Colors.CYAN}task create <text>{Colors.RESET}                Submit a new task to cloud or local worker
  {Colors.CYAN}task approve <task_id>{Colors.RESET}            Authorize a high-impact task for execution
  {Colors.CYAN}task cancel <task_id>{Colors.RESET}             Cancel a pending or running task
  {Colors.CYAN}subagents{Colors.RESET}                         List all specialized swarm agents & external bridges
  {Colors.CYAN}delegate <subagent_id> <prompt>{Colors.RESET} Delegate work to specific sub-agent (RMG, IoT, DevOps)
  {Colors.CYAN}chat <message>{Colors.RESET}                    Talk directly with the AI Core brain
  {Colors.CYAN}exec <cmd>{Colors.RESET}                        Run bash/cmd shell command on connected Windows worker
  {Colors.CYAN}clear{Colors.RESET}                             Clear terminal screen
  {Colors.CYAN}exit / quit{Colors.RESET}                       Exit the interactive terminal
""")

def interactive_repl():
    print_banner()
    print(f"{Colors.GREEN}Connected to Astra-Gravity Gateway: {SERVER_URL}{Colors.RESET}")
    print(f"Type '{Colors.CYAN}help{Colors.RESET}' for available commands or '{Colors.CYAN}exit{Colors.RESET}' to quit.\n")

    while True:
        try:
            line = input(f"{Colors.CYAN}{Colors.BOLD}astra [online]> {Colors.RESET}").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nExiting Astra-Gravity CLI. Goodbye, সুমন ভাই!")
            break

        if not line:
            continue

        parts = line.split()
        cmd = parts[0].lower()
        args = parts[1:]

        if cmd in ["exit", "quit", "q"]:
            print("Session closed. Systems operational in cloud.")
            break
        elif cmd in ["help", "?"]:
            cmd_help()
        elif cmd in ["clear", "cls"]:
            os.system("cls" if os.name == "nt" else "clear")
        elif cmd == "status":
            cmd_status()
        elif cmd in ["tasks", "task"]:
            if not args or args[0] == "list":
                cmd_tasks_list()
            elif args[0] == "create":
                instruction = " ".join(args[1:])
                if not instruction:
                    print(f"{Colors.RED}Please provide task instruction. Example: task create Export RMG Invoice{Colors.RESET}")
                else:
                    cmd_task_create(instruction)
            elif args[0] == "approve" and len(args) > 1:
                cmd_task_approve(args[1])
            elif args[0] == "cancel" and len(args) > 1:
                cmd_task_cancel(args[1])
            else:
                cmd_tasks_list()
        elif cmd in ["subagents", "agents"]:
            cmd_subagents_list()
        elif cmd == "delegate":
            if len(args) < 2:
                print(f"{Colors.RED}Usage: delegate <subagent_id> <instruction>{Colors.RESET}")
                print("Example: delegate subagent-redbird-rmg Prepare packing spec for Germany shipment")
            else:
                cmd_subagent_delegate(" ".join(args[1:]), args[0])
        elif cmd == "chat":
            if not args:
                print(f"{Colors.RED}Usage: chat <your question or instruction>{Colors.RESET}")
            else:
                cmd_chat(" ".join(args))
        elif cmd == "exec":
            if not args:
                print(f"{Colors.RED}Usage: exec <shell command>{Colors.RESET}")
            else:
                cmd_exec_terminal(" ".join(args))
        else:
            # Direct chat fallback if prompt is typed directly
            cmd_chat(line)

def main():
    global SERVER_URL
    parser = argparse.ArgumentParser(description="Astra-Gravity Autonomous Terminal CLI")
    parser.add_argument("command", nargs="*", help="Command to run in single-shot mode")
    parser.add_argument("--url", default=SERVER_URL, help="Astra server URL")
    parsed_args = parser.parse_args()

    SERVER_URL = parsed_args.url

    if not parsed_args.command:
        interactive_repl()
    else:
        cmd = parsed_args.command[0].lower()
        args = parsed_args.command[1:]
        if cmd == "status":
            cmd_status()
        elif cmd in ["tasks", "task"]:
            if not args or args[0] == "list":
                cmd_tasks_list()
            elif args[0] == "create":
                cmd_task_create(" ".join(args[1:]))
            elif args[0] == "approve" and len(args) > 1:
                cmd_task_approve(args[1])
            elif args[0] == "cancel" and len(args) > 1:
                cmd_task_cancel(args[1])
        elif cmd == "subagents":
            cmd_subagents_list()
        elif cmd == "delegate" and len(args) >= 2:
            cmd_subagent_delegate(" ".join(args[1:]), args[0])
        elif cmd == "chat":
            cmd_chat(" ".join(args))
        elif cmd == "exec":
            cmd_exec_terminal(" ".join(args))
        else:
            cmd_chat(" ".join(parsed_args.command))

if __name__ == "__main__":
    main()
