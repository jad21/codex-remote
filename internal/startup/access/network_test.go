package access

import (
	"net"
	"testing"
)

type fixedInterfaces []net.Interface

func (items fixedInterfaces) Interfaces() ([]net.Interface, error) { return items, nil }

type fixedAddresses map[int][]net.Addr

func (items fixedAddresses) Addrs(iface net.Interface) ([]net.Addr, error) {
	return items[iface.Index], nil
}

// Objetivo: elegir una IPv4 global antes que una VPN y estabilizar empates.
// Flujo: interfaces activas -> clase por prioridad -> ordenar -> primera dirección.
// ```mermaid
// flowchart LR
// A[Interfaces] --> B[Clasificar]
// B --> C[Priorizar]
// C --> D[Elegir primera]
// ```
func TestDiscoverPrefersPublicThenStableVPN(t *testing.T) {
	interfaces := fixedInterfaces{
		{Index: 4, Name: "wg1", Flags: net.FlagUp},
		{Index: 3, Name: "eth0", Flags: net.FlagUp},
		{Index: 2, Name: "wlan0", Flags: net.FlagUp},
		{Index: 1, Name: "lo", Flags: net.FlagUp | net.FlagLoopback},
		{Index: 5, Name: "tun-down", Flags: 0},
	}
	addresses := fixedAddresses{
		4: {ip("10.8.0.2")}, 3: {ip("8.8.8.8")}, 2: {ip("1.1.1.1")},
		1: {ip("127.0.0.1")}, 5: {ip("9.9.9.9")},
	}
	got, err := Discover(fixedInterfaces(interfaces), addresses)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 3 || got[0].IP.String() != "8.8.8.8" || got[1].IP.String() != "1.1.1.1" || got[2].Class != VPN {
		t.Fatalf("unexpected priority order: %#v", got)
	}
}

// Objetivo: ignorar redes privadas en interfaces ordinarias y deduplicar IPs.
// Flujo: enumerar -> filtrar IPv4 utilizable -> deduplicar -> fallback local.
// ```mermaid
// flowchart LR
// A[Enumerar] --> B{Utilizable?}
// B -->|sí| C[Deduplicar]
// B -->|no| D[Omitir]
// C --> E{Vacío?}
// E -->|sí| F[127.0.0.1]
// ```
func TestDiscoverExcludesPrivateNonVPNAndDeduplicates(t *testing.T) {
	interfaces := fixedInterfaces{{Index: 1, Name: "enp1", Flags: net.FlagUp}, {Index: 2, Name: "enp2", Flags: net.FlagUp}}
	addresses := fixedAddresses{1: {ip("192.168.1.2"), ip("127.0.0.1")}, 2: {ip("192.168.1.2")}}
	got, err := Discover(interfaces, addresses)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Class != Local || got[0].IP.String() != "127.0.0.1" {
		t.Fatalf("unexpected fallback: %#v", got)
	}
}

// Objetivo: desempatar IP duplicada de forma estable según el nombre de interfaz.
// Flujo: IP repetida en interfaces -> conservar lexicográficamente la primera.
// ```mermaid
// flowchart LR
// A[Dirección repetida] --> B[Ordenar interfaces]
// B --> C[Conservar la primera]
// ```
func TestDiscoverDeduplicatesToStableInterface(t *testing.T) {
	interfaces := fixedInterfaces{{Index: 2, Name: "wlan0", Flags: net.FlagUp}, {Index: 1, Name: "eth0", Flags: net.FlagUp}}
	addresses := fixedAddresses{1: {ip("8.8.8.8")}, 2: {ip("8.8.8.8")}}
	got, err := Discover(interfaces, addresses)
	if err != nil || len(got) != 1 || got[0].Interface != "eth0" {
		t.Fatalf("unstable duplicate selection: %#v, %v", got, err)
	}
}

// Objetivo: reconocer túneles WireGuard con nombres personalizados sin confundir redes ordinarias.
// ```mermaid
// flowchart LR
// A[Interfaz punto a punto] --> B[IP de VPN] --> C[Anunciar VPN]
// ```
func TestDiscoverPointToPointVPNWithCustomName(t *testing.T) {
	interfaces := fixedInterfaces{{Index: 1, Name: "wt0", Flags: net.FlagUp | net.FlagPointToPoint}}
	addresses := fixedAddresses{1: {ip("100.115.176.100")}}
	got, err := Discover(interfaces, addresses)
	if err != nil || len(got) != 1 || got[0].Class != VPN || got[0].IP.String() != "100.115.176.100" {
		t.Fatalf("VPN point-to-point not detected: %#v, %v", got, err)
	}
}

func ip(value string) net.Addr { return &net.IPNet{IP: net.ParseIP(value), Mask: net.CIDRMask(32, 32)} }
