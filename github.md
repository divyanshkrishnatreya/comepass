# 🚀 Setup Multiple GitHub Accounts (SSH-Based)

## Objective
Configure multiple GitHub accounts (e.g., personal + work) on a single machine using SSH, ensuring seamless authentication without manual switching.

---

## 🧠 Strategy
- Use **separate SSH keys per account**
- Map each key via `~/.ssh/config`
- Use **custom host aliases**
- Assign Git identity per repository

---

## 🔐 Step 1: Generate SSH Keys

```bash
ssh-keygen -t ed25519 -C "your_personal_email" -f ~/.ssh/id_ed25519_personal
ssh-keygen -t ed25519 -C "your_work_email" -f ~/.ssh/id_ed25519_work