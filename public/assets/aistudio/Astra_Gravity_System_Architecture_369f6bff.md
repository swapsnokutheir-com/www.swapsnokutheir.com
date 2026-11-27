# Astra-Gravity & Red Bird International: System Architecture & Deployment Guide

## 1. System Overview
**Astra-Gravity** is an autonomous multi-agent orchestration platform integrated with **Red Bird International** business operations. It features a dual-persona AI system (Astra for the owner, SwapnoGuti for customers) and a cross-platform synchronization layer using Firebase.

## 2. Core Architecture Components

### A. Frontend (React + Vite + Tailwind)
- **Astra Dashboard:** Real-time telemetry, agent swarm control, and business toolsets.
- **Security Sentinel:** Real-time threat monitoring and Cloudflare integration.
- **Autonomous Workspace:** Multi-document editor with version control and Firestore sync.
- **SwapnoGuti Commerce:** Customer-facing fashion assistant and order validation interface.

### B. Backend Services (Express + Node.js)
- **Central Gemini Service:** Unified text generation with dynamic model fallback (gemini-3.1-flash-lite, gemini-flash-latest, etc.).
- **Telegram Bridge:** Bi-directional owner control and notification system.
- **Agent Swarm Orchestrator:** Decomposition of complex tasks into sub-agent execution plans.
- **Task Manager:** Approval-based lifecycle management for autonomous actions.
- **Pipeline Gateway:** Secure routing for business documents, images, and voice generation.

### C. Data & Cloud Integration
- **Firebase Firestore:** Persistent synchronization for chats, projects, tasks, and user profiles.
- **Firebase Auth:** Google-based secure login for the owner (sumon.hanwha@gmail.com).
- **Cloudflare Shield:** Edge protection and custom domain management.
- **Base44 Uplink:** Real-time status reporting for external agent nodes.

## 3. Feature Matrix
| Feature Group | Key Features |
| :--- | :--- |
| **Astra Persona** | Natural Bengali/English assistant, "সুমন ভাই" address, Red Bird context. |
| **SwapnoGuti** | Fashion assistant, Panjabi/Saree catalog, Dry-run order validation. |
| **Swarm Control** | Task decomposition, Multi-agent collaboration, Approval system. |
| **Toolbox** | Proforma Invoice generator, Image generation, Voice (TTS), APK build tools. |
| **Security** | Firewall control, Audit logs, WhatsApp monitor, Cloudflare Sentinels. |
| **Logistics** | Telegram task archive, Catalog management, Cloud archives. |

## 4. Security Lockdown
- **Firestore Rules:** Strictly limited to the owner (`sumon.hanwha@gmail.com`) via email-verified checks.
- **Telegram Auth:** Only chat IDs `5439294004` (Live Owner), `89421045`, `77665544` are authorized.
- **Key Safety:** `GEMINI_API_KEY` and tokens are strictly server-side only.

---

## 5. Firebase CLI Installation & Hosting Guide

Follow these steps to deploy the application from your local machine:

### Step 1: Install Firebase Tools
Open your terminal and install the global CLI tools:
```bash
npm install -g firebase-tools
```

### Step 2: Authenticate
Log in to your Google account (use the email `sumon.hanwha@gmail.com`):
```bash
firebase login
```

### Step 3: Project Initialization
Navigate to the project root and link to your existing project:
```bash
firebase use --add gen-lang-client-0672678531
```
*(Select 'default' as the alias when prompted)*

### Step 4: Verification of Configuration
Ensure these files exist in your root directory (already provided in the system):
- **`firebase.json`**: Configures `dist/` as the public folder.
- **`.firebaserc`**: Links to the correct project ID.
- **`package.json`**: Contains `"build": "vite build"`.

### Step 5: Build and Deploy
Run the following commands to go live:
```bash
# Generate the production build
npm run build

# Deploy Hosting and Security Rules
firebase deploy --only hosting,firestore:rules
```

---
**Author:** Astra-Gravity Autonomous System
**Project:** Red Bird International
**Date:** October 2026
