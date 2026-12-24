// Package access discovers the deterministic network address advertised at startup.
package access

import (
	"errors"
	"net"
	"net/netip"
	"sort"
	"strings"
)

// AddressClass identifies the network scope advertised by Codex Web.
type AddressClass uint8

const (
	Public AddressClass = iota
	VPN
	Local
)

func (class AddressClass) String() string {
	switch class {
	case Public:
		return "pública"
	case VPN:
		return "VPN"
	default:
		return "local"
	}
}

// Candidate is one usable address and its interface classification.
type Candidate struct {
	Interface string
	IP        netip.Addr
	Class     AddressClass
}

// InterfaceSource and AddressSource keep network discovery injectable in tests.
type InterfaceSource interface {
	Interfaces() ([]net.Interface, error)
}
type AddressSource interface {
	Addrs(net.Interface) ([]net.Addr, error)
}

type systemInterfaces struct{}

func (systemInterfaces) Interfaces() ([]net.Interface, error) { return net.Interfaces() }

type systemAddresses struct{}

func (systemAddresses) Addrs(iface net.Interface) ([]net.Addr, error) { return iface.Addrs() }

// Discover ranks active addresses public, VPN, then loopback and makes ties stable.
func Discover(interfaces InterfaceSource, addresses AddressSource) ([]Candidate, error) {
	items, err := interfaces.Interfaces()
	if err != nil {
		return nil, errors.New("discover network interfaces")
	}
	byAddress := make(map[netip.Addr]Candidate)
	addressFailures := 0
	for _, iface := range items {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := addresses.Addrs(iface)
		if err != nil {
			addressFailures++
			continue
		}
		for _, raw := range addrs {
			ip := addressIP(raw)
			if !ip.IsValid() || !ip.Is4() || ip.IsLoopback() || ip.IsUnspecified() || ip.IsLinkLocalUnicast() || ip.IsMulticast() {
				continue
			}
			class, ok := classify(iface, ip)
			if !ok {
				continue
			}
			candidate := Candidate{Interface: iface.Name, IP: ip, Class: class}
			previous, exists := byAddress[ip]
			if !exists || candidate.Interface < previous.Interface {
				byAddress[ip] = candidate
			}
		}
	}
	candidates := make([]Candidate, 0, len(byAddress))
	for _, candidate := range byAddress {
		candidates = append(candidates, candidate)
	}
	if len(candidates) == 0 {
		if addressFailures > 0 {
			return nil, errors.New("cannot read addresses from active network interfaces")
		}
		return []Candidate{{Interface: "localhost", IP: netip.MustParseAddr("127.0.0.1"), Class: Local}}, nil
	}
	sort.Slice(candidates, func(i, j int) bool {
		if candidates[i].Class != candidates[j].Class {
			return candidates[i].Class < candidates[j].Class
		}
		if candidates[i].Interface != candidates[j].Interface {
			return candidates[i].Interface < candidates[j].Interface
		}
		return candidates[i].IP.Less(candidates[j].IP)
	})
	return candidates, nil
}

// Default discovers the system network and returns the highest-priority address.
func Default() (Candidate, error) {
	items, err := Discover(systemInterfaces{}, systemAddresses{})
	if err != nil {
		return Candidate{}, err
	}
	return items[0], nil
}

func addressIP(raw net.Addr) netip.Addr {
	var ip net.IP
	switch value := raw.(type) {
	case *net.IPNet:
		ip = value.IP
	case *net.IPAddr:
		ip = value.IP
	default:
		return netip.Addr{}
	}
	parsed, ok := netip.AddrFromSlice(ip)
	if !ok {
		return netip.Addr{}
	}
	return parsed.Unmap()
}

func classify(iface net.Interface, ip netip.Addr) (AddressClass, bool) {
	if isPublic(ip) {
		return Public, true
	}
	// Los túneles punto a punto pueden tener nombres personalizados, como wt0.
	if (isVPN(iface.Name) || iface.Flags&net.FlagPointToPoint != 0) && ip.IsGlobalUnicast() {
		return VPN, true
	}
	return Local, false
}

func isPublic(ip netip.Addr) bool {
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast() {
		return false
	}
	for _, prefix := range []string{"100.64.0.0/10", "192.0.0.0/24", "192.0.2.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "240.0.0.0/4"} {
		if netip.MustParsePrefix(prefix).Contains(ip) {
			return false
		}
	}
	return true
}

func isVPN(name string) bool {
	name = strings.ToLower(name)
	for _, prefix := range []string{"tun", "tap", "wg", "tailscale"} {
		if strings.HasPrefix(name, prefix) {
			return true
		}
	}
	return false
}
