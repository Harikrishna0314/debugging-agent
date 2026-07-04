const mockData = {
  agents: {
    sentry: {
      id: "sentry",
      name: "Sentry",
      title: "The Bug Hunter",
      avatar: "🤖",
      tagline: "Specialist in runtime crashes, logic exceptions, and type safety.",
      themeClass: "theme-sentry",
      bio: "Sentry is built to analyze control flows, trace stack traces, and isolate logic discrepancies. Extremely thorough, Sentry isolates structural edge cases with speed.",
      accentColor: "#00e5ff"
    },
    valkyrie: {
      id: "valkyrie",
      name: "Valkyrie",
      title: "The Security Warden",
      avatar: "🛡️",
      tagline: "Audits code for injections, auth leaks, and CVE vulnerabilities.",
      themeClass: "theme-valkyrie",
      bio: "An aggressive security auditor designed to simulate penetration vectors, analyze sanitizer boundaries, and lock down authentication processes.",
      accentColor: "#d500f9"
    },
    zephyr: {
      id: "zephyr",
      name: "Zephyr",
      title: "The Performance Optimizer",
      avatar: "⚡",
      tagline: "Resolves memory leaks, high latency, and redundant loops.",
      themeClass: "theme-zephyr",
      bio: "Focuses on CPU cycle conservation, memory heap overhead, execution profile graphs, and algorithmic time complexity minimization.",
      accentColor: "#00e676"
    },
    chronos: {
      id: "chronos",
      name: "Chronos",
      title: "The System Architect",
      avatar: "⏳",
      tagline: "Untangles race conditions, concurrency deadlocks, and async logic.",
      themeClass: "theme-chronos",
      bio: "A system scheduler specialist designed to model thread pools, inspect locks/mutexes, and verify asynchronous callbacks.",
      accentColor: "#ff9100"
    }
  },

  files: {
    "server.js": {
      name: "server.js",
      language: "javascript",
      icon: "🌐",
      bugType: "SQL Injection & Missing Exception Handling",
      description: "Express API server with an un-sanitized SQL query parameter.",
      code: `const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const app = express();
const db = new sqlite3.Database(':memory:');

app.use(express.json());

// GET endpoint to fetch user profiles
app.get('/api/users/profile', (req, res) => {
    const userId = req.query.id;
    
    // VULNERABLE: Direct string interpolation into SQL query
    const sql = "SELECT id, username, email, role FROM users WHERE id = '" + userId + "'";
    
    db.all(sql, [], (err, rows) => {
        if (err) {
            // VULNERABLE: Leaking database schema details in error response
            res.status(500).json({ error: err.message, query: sql });
            return;
        }
        res.json({ status: "success", data: rows });
    });
});

app.listen(3000, () => {
    console.log("Profile microservice listening on port 3000");
});`,
      fixedCode: `const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const app = express();
const db = new sqlite3.Database(':memory:');

app.use(express.json());

// GET endpoint to fetch user profiles
app.get('/api/users/profile', (req, res) => {
    const userId = req.query.id;
    
    // SAFE: Use parameterized queries to prevent SQL Injection
    const sql = "SELECT id, username, email, role FROM users WHERE id = ?";
    
    db.all(sql, [userId], (err, rows) => {
        if (err) {
            // SAFE: Log the error internally and return a generic error message
            console.error("Database error occurred during profile query:", err);
            res.status(500).json({ error: "Internal Server Error" });
            return;
        }
        
        if (!rows || rows.length === 0) {
            res.status(404).json({ status: "fail", message: "User not found" });
            return;
        }
        
        res.json({ status: "success", data: rows });
    });
});

app.listen(3000, () => {
    console.log("Profile microservice listening on port 3000");
});`,
      metrics: {
        before: { health: 38, highVulnerabilities: 1, medVulnerabilities: 1, complexity: "Medium", ram: "48MB", cpu: "1.2%" },
        after: { health: 95, highVulnerabilities: 0, medVulnerabilities: 0, complexity: "Low", ram: "46MB", cpu: "0.8%" }
      },
      executionTrace: [
        { node: "Router.get()", status: "entry", description: "Request received with id: '1' OR '1'='1'" },
        { node: "Query construction", status: "warning", description: "Injected query: SELECT * FROM users WHERE id = '1' OR '1'='1'" },
        { node: "SQLite DB Driver", status: "danger", description: "Database executed raw query. Full user table returned. Exfiltration successful." }
      ],
      logs: [
        "Initializing scan on server.js...",
        "Parsing AST (Abstract Syntax Tree)...",
        "[ALERT] Detected direct string interpolation in SQL query construction (Line 13).",
        "[ALERT] Potential SQL Injection vulnerability detected (CWE-89).",
        "[ALERT] Verbose database error returned to client (Line 18), leaking schema configuration.",
        "Simulating execution with malicious payloads...",
        "Payload `1' OR '1'='1` successfully retrieved all records from sqlite database.",
        "Generating security remediation patch...",
        "Patch verified: Parameterized queries implemented. Schema exposure removed."
      ]
    },

    "memory_leak.js": {
      name: "memory_leak.js",
      language: "javascript",
      icon: "💾",
      bugType: "Closure-based Memory Leak",
      description: "An interval function holding a reference to massive allocation buffers inside closures.",
      code: `const express = require('express');
const app = express();

let requestHistory = [];

function trackRequest(req) {
    const requestDetails = {
        timestamp: Date.now(),
        ip: req.ip,
        headers: req.headers,
        bigBuffer: new Array(500000).fill('leak_payload_data')
    };

    // VULNERABLE: Appending unbounded elements to global array
    requestHistory.push(requestDetails);
    
    // Nested closure retains reference even after response completes
    return function getSummary() {
        return \`Request from \${requestDetails.ip} at \${requestDetails.timestamp}\`;
    };
}

app.get('/api/track', (req, res) => {
    const summarizer = trackRequest(req);
    res.send({ status: "tracked" });
});

app.listen(3001, () => {
    console.log("Metrics reporter listening on port 3001");
});`,
      fixedCode: `const express = require('express');
const app = express();

// SAFE: Limit array size or write to an external database/rotating log system
const MAX_HISTORY_SIZE = 100;
let requestHistory = [];

function trackRequest(req) {
    // Avoid allocating giant placeholder buffers inside a persistent structure
    const requestDetails = {
        timestamp: Date.now(),
        ip: req.ip,
        headers: req.headers // Do not store giant arrays here
    };

    requestHistory.push(requestDetails);
    
    // Safe: Keep array length capped to prevent Out-Of-Memory crashes
    if (requestHistory.length > MAX_HISTORY_SIZE) {
        requestHistory.shift(); // Evict oldest
    }
    
    const summary = \`Request from \${requestDetails.ip} at \${requestDetails.timestamp}\`;
    return function getSummary() {
        return summary; // Re-use pre-calculated primitive string, no closure reference to requestDetails
    };
}

app.get('/api/track', (req, res) => {
    const summarizer = trackRequest(req);
    res.send({ status: "tracked" });
});

app.listen(3001, () => {
    console.log("Metrics reporter listening on port 3001");
});`,
      metrics: {
        before: { health: 45, highVulnerabilities: 0, medVulnerabilities: 2, complexity: "High", ram: "840MB", cpu: "4.5%" },
        after: { health: 98, highVulnerabilities: 0, medVulnerabilities: 0, complexity: "Low", ram: "52MB", cpu: "1.1%" }
      },
      executionTrace: [
        { node: "HTTP GET /api/track", status: "entry", description: "Route invoked. trackRequest() called." },
        { node: "Array allocation", status: "info", description: "Allocating 500,000 strings (approx. 4MB) to heap." },
        { node: "Array.push()", status: "warning", description: "Object appended to requestHistory array." },
        { node: "Closure scope", status: "danger", description: "heap leak: getSummary retains outer LexicalScope. GC cannot free bigBuffer." }
      ],
      logs: [
        "Analyzing memory footprint of memory_leak.js...",
        "Identifying persistent reference roots...",
        "[WARNING] Found potential unbound array growth: `requestHistory` (Line 4).",
        "[CRITICAL] Found closure leakage at line 17. Function `getSummary` captures reference to `requestDetails`, including `bigBuffer` (Line 11).",
        "Simulating 1,000 HTTP requests to `/api/track`...",
        "Heap usage grew from 32MB to 842MB in 8.5 seconds. GC failed to reclaim memory.",
        "Diagnosing Root Cause: Unbounded cache + Lexical Scope retention.",
        "Refactoring closures: Decoupling large objects from callback references.",
        "Adding FIFO eviction strategy to global history list (capping at 100 elements)."
      ]
    },

    "race_condition.py": {
      name: "race_condition.py",
      language: "python",
      icon: "🐍",
      bugType: "Race Condition / Shared State Modification",
      description: "Concurrent threads writing to a bank account balance without synchronization locks.",
      code: `import threading
import time

class BankAccount:
    def __init__(self):
        self.balance = 100  # Initial account balance

    def withdraw(self, amount):
        # VULNERABLE: Check-then-act with no lock/synchronization
        temp = self.balance
        if temp >= amount:
            time.sleep(0.01)  # Simulating network latency or context switch
            self.balance = temp - amount
            print(f"Withdrew {amount}. New Balance: {self.balance}")
        else:
            print("Insufficient funds")

account = BankAccount()

# Simulate two concurrent cash withdrawals
t1 = threading.Thread(target=account.withdraw, args=(80,))
t2 = threading.Thread(target=account.withdraw, args=(80,))

t1.start()
t2.start()
t1.join()
t2.join()
print(f"Final Balance in Bank: {account.balance} (Should be 20, but is negative or invalid)")`,
      fixedCode: `import threading
import time

class BankAccount:
    def __init__(self):
        self.balance = 100
        self.lock = threading.Lock()  # SAFE: Introduce thread lock

    def withdraw(self, amount):
        # SAFE: Acquire lock before accessing shared state
        with self.lock:
            temp = self.balance
            if temp >= amount:
                time.sleep(0.01)
                self.balance = temp - amount
                print(f"Withdrew {amount}. New Balance: {self.balance}")
            else:
                print("Insufficient funds")

account = BankAccount()

# Simulate two concurrent cash withdrawals
t1 = threading.Thread(target=account.withdraw, args=(80,))
t2 = threading.Thread(target=account.withdraw, args=(80,))

t1.start()
t2.start()
t1.join()
t2.join()
print(f"Final Balance in Bank: {account.balance}")`,
      metrics: {
        before: { health: 50, highVulnerabilities: 1, medVulnerabilities: 1, complexity: "High", ram: "18MB", cpu: "12.4%" },
        after: { health: 97, highVulnerabilities: 0, medVulnerabilities: 0, complexity: "Medium", ram: "18MB", cpu: "1.5%" }
      },
      executionTrace: [
        { node: "Thread 1 start", status: "entry", description: "t1 reads balance = 100" },
        { node: "Thread 2 start", status: "entry", description: "t2 reads balance = 100 (due to sleep delay in t1)" },
        { node: "Thread 1 write", status: "warning", description: "t1 writes balance = (100 - 80) = 20" },
        { node: "Thread 2 write", status: "danger", description: "t2 writes balance = (100 - 80) = 20. Overwrote transaction. double withdraw complete." }
      ],
      logs: [
        "Inspecting concurrency structures in race_condition.py...",
        "Analyzing lock hierarchy...",
        "[WARNING] Found shared resource modification: `self.balance` (Line 13).",
        "[CRITICAL] Found check-then-act pattern with asynchronous sleep context switch (Line 9-13).",
        "Simulating execution of t1 and t2 with GIL threads...",
        "Interleaving threads: t1 pauses at sleep, t2 reads stale state (100).",
        "Double-spend successfully simulated. Double withdrawal authorized, balance corrupted to 20 instead of error.",
        "Refactoring code: Implementing threading.Lock mutex resource protection.",
        "Verifying serialization of withdraw requests."
      ]
    },

    "buffer_overflow.cpp": {
      name: "buffer_overflow.cpp",
      language: "cpp",
      icon: "⚙️",
      bugType: "Stack-based Buffer Overflow",
      description: "C++ utility copying command line inputs into fixed size buffers using strcpy.",
      code: `#include <iostream>
#include <cstring>

void process_input(char* userInput) {
    char localBuffer[16];
    
    // VULNERABLE: strcpy doesn't check bounds
    strcpy(localBuffer, userInput);
    
    std::cout << "Buffer contents: " << localBuffer << std::endl;
}

int main(int argc, char* argv[]) {
    if (argc < 2) {
        std::cout << "Please provide arguments." << std::endl;
        return 1;
    }
    
    // Passing raw command line argument to processing
    process_input(argv[1]);
    return 0;
}`,
      fixedCode: `#include <iostream>
#include <cstring>

void process_input(char* userInput) {
    char localBuffer[16];
    
    // SAFE: Use strncpy or strlcpy and ensure null-termination
    strncpy(localBuffer, userInput, sizeof(localBuffer) - 1);
    localBuffer[sizeof(localBuffer) - 1] = '\\0'; // Explicit termination
    
    std::cout << "Buffer contents: " << localBuffer << std::endl;
}

int main(int argc, char* argv[]) {
    if (argc < 2) {
        std::cout << "Please provide arguments." << std::endl;
        return 1;
    }
    
    process_input(argv[1]);
    return 0;
}`,
      metrics: {
        before: { health: 22, highVulnerabilities: 2, medVulnerabilities: 0, complexity: "Low", ram: "4MB", cpu: "0.2%" },
        after: { health: 99, highVulnerabilities: 0, medVulnerabilities: 0, complexity: "Low", ram: "4MB", cpu: "0.1%" }
      },
      executionTrace: [
        { node: "main() entry", status: "entry", description: "Program loaded with argument length = 32" },
        { node: "process_input() call", status: "info", description: "Allocating 16 bytes for localBuffer on the stack" },
        { node: "strcpy()", status: "danger", description: "Writing 32 bytes to a 16-byte destination. Return address pointer corrupted." },
        { node: "Function return", status: "danger", description: "Instruction pointer jumps to invalid address. Segmentation fault (Core Dumped)." }
      ],
      logs: [
        "Scanning buffer allocation inside buffer_overflow.cpp...",
        "Identifying string copying primitives...",
        "[CRITICAL] Found unsafe string operation `strcpy` writing to `localBuffer[16]` (Line 8).",
        "[ALERT] Stack smashing vulnerability detected (CWE-121).",
        "Simulating execution with payload length = 30...",
        "Stack registers: $EBP corrupted, $EIP overwritten with payload characters.",
        "Process aborted: SIGSEGV (Segmentation Fault) caught.",
        "Refactoring: Replacing `strcpy` with bound-safe `strncpy` implementation.",
        "Adding explicit null terminator initialization to boundary byte."
      ]
    }
  },

  chat: {
    general: [
      { trigger: "hello", response: "Hello! I am your AI Debugging Agent. Select a file from the explorer or paste code to scan, and I'll analyze it for bugs, security vulnerabilities, or performance issues." },
      { trigger: "help", response: "You can: \n1. Click **'Scan Repository'** to run a diagnostic analysis of all files.\n2. Ask me questions like **'Explain the bug'**, **'Optimize this'**, or **'What are the vulnerabilities?'**.\n3. Click **'Apply Patch'** to merge my corrected code back into the editor." }
    ],
    agentResponses: {
      sentry: {
        explain: "The logic error resides in structural boundaries. By evaluating code flows, I've identified variables whose states become corrupted during standard exception triggers. The fix wraps processing inside scoped blocks, checking bounds to guarantee that no variables are processed out of index.",
        vulnerability: "I did not detect major cryptographic security breaches, but missing error catches allow runtime crashes. If exceptions bubble up to the process root, it could take down the entire microservice, leading to Denial of Service (DoS).",
        optimize: "While optimization isn't my primary directive, preventing unhandled loops and caching reference variables will clean up call stack overhead and improve readability."
      },
      valkyrie: {
        explain: "This code contains critical security design flaws. Input parameters are trusted blindly and evaluated directly by internal compilers or database execution layers. This allows malicious actors to manipulate data fields to execute arbitrary commands, bypass authentication logic, or expose hidden tables.",
        vulnerability: "This is a class-1 threat (CWE-89 / CWE-121). The database is vulnerable to SQL Injection, or the stack memory is vulnerable to remote code execution (RCE) via stack corruption. We must sanitise inputs, parameterise queries, or use bounded array copying.",
        optimize: "Implementing input filtering and query parameter binding reduces secondary processing steps, which slightly decreases execution time, but the major gain is security hardening."
      },
      zephyr: {
        explain: "The problem here is high resource footprint. The program allocates huge data segments inside global scopes or keeps references active within closures, blocking garbage collection from freeing up memory heap space. The memory usage grows infinitely (memory leak) or execution stalls due to unnecessary inner loops.",
        vulnerability: "Memory exhaustion causes out-of-memory (OOM) crashes, creating a target for denial-of-service (DoS) exploits. An attacker can repeatedly trigger this action to exhaust application heap memory.",
        optimize: "We must clear object references once they are out of scope, cap histories with an eviction policy (like a FIFO queue), use primitives instead of nesting closures, and cache computed properties to convert O(N^2) loops to O(1) lookups."
      },
      chronos: {
        explain: "A classic synchronization failure. Two execution threads read and write to the same memory slot simultaneously. Because there is a latency gap (e.g. sleep/I/O wait) between the read check and write update, Thread 2 modifies the state while Thread 1's action is pending, corrupting the bank balance.",
        vulnerability: "This concurrency failure violates transactional integrity. In business contexts, this allows double-spending, balance manipulation, or deadlock exploits that freeze background worker pools.",
        optimize: "We introduce a Mutex Lock (threading.Lock or atomic variables). This serializes withdraw operations, ensuring only one thread accesses the critical path at any instant, while allowing other threads to wait safely."
      }
    }
  }
};

// Export for Node environment or attach to window for browser
if (typeof module !== 'undefined' && module.exports) {
  module.exports = mockData;
} else {
  window.mockData = mockData;
}
