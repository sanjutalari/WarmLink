import React from "react";
import { Warehouse, Truck } from "lucide-react";
import { names } from "../api/policy.mjs";
const nodes = [
  [87, 109],
  [272, 125],
  [420, 68],
  [506, 212],
];
const links = {
  "01": "M87 109 L143 109 187 147 238 147 272 125",
  12: "M272 125 L314 96 379 96 420 68",
  23: "M420 68 L465 114 465 163 506 212",
};
const street = [
  "M-50 109 H143 L187 147 H238 L314 96 H379 L550 -18",
  "M-10 236 L142 109 150 -15",
  "M-20 45 L112 49 225 147 290 301",
  "M400 -15 L420 68 465 114 V163 L585 308",
  "M39 300 L80 215 167 204 281 246 465 163 650 155",
  "M175 -30 L314 96 412 320",
  "M294 -20 L206 77 120 310",
  "M-30 141 L110 167 124 182 245 214 291 205 380 173 600 280",
  "M524 -10 Q577 86 516 187 L465 310",
  "M-40 15 Q193 80 282 43 T650 59",
];
export default function RouteMap({ run: r, p, detail, large }) {
  const current = r?.stops.map((x) => x.i + 1) || [],
    active = [r?.from || 0, ...current];
  const next = p?.stops.map((x) => x.i + 1) || [];
  const route = (a, b) =>
    links[[a, b].sort().join("")] ||
    "M" + nodes[a].join(" ") + "L" + nodes[b].join(" ");
  return (
    <div className={"map " + (large ? "large" : "")}>
      <svg
        viewBox="0 0 600 288"
        aria-label="Illustrative South Delhi route"
        role="img"
      >
        <defs>
          <pattern
            id="blocks"
            width="88"
            height="69"
            patternTransform="rotate(-19)"
            patternUnits="userSpaceOnUse"
          >
            <rect width="88" height="69" fill="var(--paper, #eff4ff)" />
            {[
              [2, 2, 27, 22],
              [32, 2, 54, 22],
              [2, 27, 17, 40],
              [22, 27, 31, 16],
              [22, 46, 31, 21],
              [56, 27, 30, 40],
            ].map(([x, y, w, h], i) => (
              <rect
                key={i}
                x={x}
                y={y}
                width={w}
                height={h}
                rx="2"
                fill={i % 2 ? "var(--block, #dce7f7)" : "var(--block-alt, #dbe3f2)"}
              />
            ))}
          </pattern>
        </defs>
        <rect width="600" height="288" fill="url(#blocks)" />
        <g fill="var(--park, #c6e7e7)">
          {[
            "M0 20 L89 35 70 94 25 89 0 69",
            "M130 214 L165 180 207 189 185 252 133 273",
            "M311 6 L354 2 385 42 349 81 294 59",
            "M548 151 L600 139 600 288 550 288 518 259",
            "M288 246 L362 210 378 260 370 288 296 288",
          ].map((d) => (
            <path d={d} key={d} />
          ))}
        </g>
        <path
          d="M588 -10Q517 50 588 103 T596 310"
          stroke="var(--river, #b5cbe4)"
          strokeWidth="31"
          fill="none"
        />
        {[11, 8].map((w) => (
          <g
            key={w}
            fill="none"
            strokeLinejoin="round"
            stroke={w === 11 ? "var(--road-edge, #c4d6f1)" : "var(--road, #ffffff)"}
            strokeWidth={w}
          >
            {street.map((d, i) => (
              <path d={d} key={d} strokeWidth={i > 5 ? w - 4 : w} />
            ))}
          </g>
        ))}
        <g fontSize="10" letterSpacing="1.3" fontWeight="600" fill="var(--district, #415c80)">
          <text x="174" y="49">
            KIDWAI NAGAR
          </text>
          <text x="40" y="245">
            HAUZ KHAS
          </text>
          <text x="312" y="195">
            GULMOHAR PARK
          </text>
          <text x="484" y="95">
            ANSARI
          </text>
        </g>
        {active.slice(1).map((q, i) => (
          <path
            key={i}
            d={route(active[i], q)}
            fill="none"
            stroke="var(--route, #0061d5)"
            strokeWidth="5"
            strokeLinejoin="round"
          />
        ))}
        {next.map((q, i) =>
          current.includes(q) ? null : (
            <path
              key={i}
              d={route(i ? next[i - 1] : r?.from || 0, q)}
              fill="none"
              stroke="var(--redirect, #6453e2)"
              strokeWidth="4.5"
              strokeDasharray="8 6"
            />
          ),
        )}
        {nodes.map(([x, y], i) => (
          <g
            key={i}
            transform={"translate(" + x + " " + y + ")"}
            className="marker"
            tabIndex="0"
            role="button"
            aria-label={i ? names[i - 1] : "Campus depot"}
            onKeyDown={(e) => {
              if (["Enter", " "].includes(e.key)) {
                e.preventDefault();
                detail(i - 1);
              }
            }}
            onClick={() => detail(i - 1)}
          >
            <circle
              r="16"
              fill={
                !i
                  ? "var(--depot, #10203b)"
                  : next.includes(i) && !current.includes(i)
                    ? "var(--alt-pin, #6453e2)"
                    : "var(--pin, #0061d5)"
              }
              stroke="var(--pin-edge, white)"
              strokeWidth="3"
            />
            {i ? (
              <text
                y="5"
                textAnchor="middle"
                fill="white"
                fontWeight="800"
                fontSize="14"
              >
                {"ABC"[i - 1]}
              </text>
            ) : (
              <Warehouse x="-8" y="-8" size="16" color="white" />
            )}
            <g transform={"translate(0 " + (i === 2 ? -36 : 36) + ")"}>
              <rect
                x="-57"
                y="-12"
                width="114"
                height="24"
                rx="6"
                fill="var(--label-bg, white)"
              />
              <text
                textAnchor="middle"
                y="4"
                fill="var(--label-text, #10203b)"
                fontSize="11.3"
                fontWeight="800"
              >
                {i ? names[i - 1] : "Campus depot"}
              </text>
            </g>
          </g>
        ))}
        {r?.status === "moving" && !r.from && current[0] === 1 && (
          <g transform="translate(184 144)">
            <circle r="15" fill="var(--alt-pin, #6453e2)" stroke="#FFFFFF" strokeWidth="2" />
            <Truck x="-9" y="-9" size="18" color="#FFFFFF" />
          </g>
        )}
      </svg>
    </div>
  );
}
