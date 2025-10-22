// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./DataStructures.sol";

/**
 * @title PaginationLib
 * @notice Library for efficient pagination of arrays to prevent gas limit issues
 * @dev Provides safe iteration patterns for large datasets
 */
library PaginationLib {
    using DataStructures for *;
    
    /**
     * @notice Error thrown when pagination parameters are invalid
     */
    error InvalidPaginationParams(uint256 offset, uint256 limit);
    error PageSizeExceedsMax(uint256 requested, uint256 max);
    
    /**
     * @notice Get paginated RecordMetadata array
     * @param _records Full array of records
     * @param _offset Starting index
     * @param _limit Maximum items to return
     * @param _activeOnly Filter for active records only
     * @return page Paginated array
     * @return hasMore Whether more records exist
     */
    function getRecordPage(
        DataStructures.RecordMetadata[] memory _records,
        uint256 _offset,
        uint256 _limit,
        bool _activeOnly
    ) internal pure returns (
        DataStructures.RecordMetadata[] memory page,
        bool hasMore
    ) {
        if (_limit > DataStructures.DEFAULT_PAGE_SIZE) {
            revert PageSizeExceedsMax(_limit, DataStructures.DEFAULT_PAGE_SIZE);
        }
        
        if (_offset >= _records.length) {
            return (new DataStructures.RecordMetadata[](0), false);
        }
        
        if (!_activeOnly) {
            uint256 end = _offset + _limit;
            if (end > _records.length) {
                end = _records.length;
            }
            
            page = new DataStructures.RecordMetadata[](end - _offset);
            for (uint256 i = 0; i < page.length; i++) {
                page[i] = _records[_offset + i];
            }
            
            hasMore = end < _records.length;
            return (page, hasMore);
        }
        
        // Count active records from offset
        uint256 activeCount = 0;
        uint256 totalScanned = 0;
        
        for (uint256 i = _offset; i < _records.length && activeCount < _limit; i++) {
            if (_records[i].isActive) {
                activeCount++;
            }
            totalScanned++;
        }
        
        page = new DataStructures.RecordMetadata[](activeCount);
        uint256 pageIndex = 0;
        
        for (uint256 i = _offset; i < _offset + totalScanned && pageIndex < activeCount; i++) {
            if (_records[i].isActive) {
                page[pageIndex++] = _records[i];
            }
        }
        
        // Check if there are more active records beyond what we scanned
        hasMore = (_offset + totalScanned < _records.length);
        return (page, hasMore);
    }
    
    /**
     * @notice Get paginated Grant array
     * @param _grants Full array of grants
     * @param _offset Starting index
     * @param _limit Maximum items to return
     * @return page Paginated array
     * @return hasMore Whether more grants exist
     */
    function getGrantPage(
        DataStructures.Grant[] memory _grants,
        uint256 _offset,
        uint256 _limit
    ) internal view returns (
        DataStructures.Grant[] memory page,
        bool hasMore
    ) {
        if (_limit > DataStructures.DEFAULT_PAGE_SIZE) {
            revert PageSizeExceedsMax(_limit, DataStructures.DEFAULT_PAGE_SIZE);
        }
        
        if (_offset >= _grants.length) {
            return (new DataStructures.Grant[](0), false);
        }
        
        // Filter out expired grants
        uint256 validCount = 0;
        uint256 scanned = 0;
        
        for (uint256 i = _offset; i < _grants.length && validCount < _limit; i++) {
            if (_grants[i].isActive && !DataStructures.isExpired(_grants[i].expiresAt)) {
                validCount++;
            }
            scanned++;
        }
        
        page = new DataStructures.Grant[](validCount);
        uint256 pageIndex = 0;
        
        for (uint256 i = _offset; i < _offset + scanned && pageIndex < validCount; i++) {
            if (_grants[i].isActive && !DataStructures.isExpired(_grants[i].expiresAt)) {
                page[pageIndex++] = _grants[i];
            }
        }
        
        hasMore = (_offset + scanned < _grants.length);
        return (page, hasMore);
    }
    
    /**
     * @notice Get paginated address array
     * @param _addresses Full array of addresses
     * @param _offset Starting index
     * @param _limit Maximum items to return
     * @return page Paginated array
     * @return hasMore Whether more addresses exist
     */
    function getAddressPage(
        address[] memory _addresses,
        uint256 _offset,
        uint256 _limit
    ) internal pure returns (
        address[] memory page,
        bool hasMore
    ) {
        if (_limit > DataStructures.DEFAULT_PAGE_SIZE) {
            revert PageSizeExceedsMax(_limit, DataStructures.DEFAULT_PAGE_SIZE);
        }
        
        if (_offset >= _addresses.length) {
            return (new address[](0), false);
        }
        
        uint256 end = _offset + _limit;
        if (end > _addresses.length) {
            end = _addresses.length;
        }
        
        page = new address[](end - _offset);
        for (uint256 i = 0; i < page.length; i++) {
            page[i] = _addresses[_offset + i];
        }
        
        hasMore = end < _addresses.length;
        return (page, hasMore);
    }
    
    /**
     * @notice Count active items in RecordMetadata array
     * @param _records Array to count
     * @return count Number of active records
     */
    function countActiveRecords(
        DataStructures.RecordMetadata[] memory _records
    ) internal pure returns (uint256 count) {
        for (uint256 i = 0; i < _records.length; i++) {
            if (_records[i].isActive) {
                count++;
            }
        }
    }
    
    /**
     * @notice Count valid grants (active and not expired)
     * @param _grants Array to count
     * @return count Number of valid grants
     */
    function countValidGrants(
        DataStructures.Grant[] memory _grants
    ) internal view returns (uint256 count) {
        for (uint256 i = 0; i < _grants.length; i++) {
            if (_grants[i].isActive && !DataStructures.isExpired(_grants[i].expiresAt)) {
                count++;
            }
        }
    }
    
    /**
     * @notice Filter records by type with pagination
     * @param _records Full array of records
     * @param _recordType Type to filter by
     * @param _offset Starting index
     * @param _limit Maximum items to return
     * @return filtered Filtered and paginated array
     * @return hasMore Whether more matching records exist
     */
    function filterRecordsByType(
        DataStructures.RecordMetadata[] memory _records,
        uint8 _recordType,
        uint256 _offset,
        uint256 _limit
    ) internal pure returns (
        DataStructures.RecordMetadata[] memory filtered,
        bool hasMore
    ) {
        if (_limit > DataStructures.DEFAULT_PAGE_SIZE) {
            revert PageSizeExceedsMax(_limit, DataStructures.DEFAULT_PAGE_SIZE);
        }
        
        // Count matching records from offset
        uint256 matchCount = 0;
        uint256 skipped = 0;
        uint256 i = 0;
        
        // Skip to offset
        while (i < _records.length && skipped < _offset) {
            if (_records[i].isActive && _records[i].recordType == _recordType) {
                skipped++;
            }
            i++;
        }
        
        // Count matches for page
        uint256 startIndex = i;
        while (i < _records.length && matchCount < _limit) {
            if (_records[i].isActive && _records[i].recordType == _recordType) {
                matchCount++;
            }
            i++;
        }
        
        // Check if more exist
        while (i < _records.length) {
            if (_records[i].isActive && _records[i].recordType == _recordType) {
                hasMore = true;
                break;
            }
            i++;
        }
        
        // Build result array
        filtered = new DataStructures.RecordMetadata[](matchCount);
        uint256 resultIndex = 0;
        
        for (i = startIndex; i < _records.length && resultIndex < matchCount; i++) {
            if (_records[i].isActive && _records[i].recordType == _recordType) {
                filtered[resultIndex++] = _records[i];
            }
        }
        
        return (filtered, hasMore);
    }
    
    /**
     * @notice Filter records by time range with pagination
     * @param _records Full array of records
     * @param _startTime Start of time range
     * @param _endTime End of time range
     * @param _offset Starting index
     * @param _limit Maximum items to return
     * @return filtered Filtered and paginated array
     * @return hasMore Whether more matching records exist
     */
    function filterRecordsByTimeRange(
        DataStructures.RecordMetadata[] memory _records,
        uint32 _startTime,
        uint32 _endTime,
        uint256 _offset,
        uint256 _limit
    ) internal pure returns (
        DataStructures.RecordMetadata[] memory filtered,
        bool hasMore
    ) {
        require(_startTime <= _endTime, "Invalid time range");
        
        if (_limit > DataStructures.DEFAULT_PAGE_SIZE) {
            revert PageSizeExceedsMax(_limit, DataStructures.DEFAULT_PAGE_SIZE);
        }
        
        // Similar pagination logic for time-based filtering
        uint256 matchCount = 0;
        uint256 skipped = 0;
        uint256 i = 0;
        
        // Skip to offset
        while (i < _records.length && skipped < _offset) {
            if (_records[i].isActive && 
                _records[i].timestamp >= _startTime && 
                _records[i].timestamp <= _endTime) {
                skipped++;
            }
            i++;
        }
        
        // Count matches for page
        uint256 startIndex = i;
        while (i < _records.length && matchCount < _limit) {
            if (_records[i].isActive && 
                _records[i].timestamp >= _startTime && 
                _records[i].timestamp <= _endTime) {
                matchCount++;
            }
            i++;
        }
        
        // Check if more exist
        while (i < _records.length) {
            if (_records[i].isActive && 
                _records[i].timestamp >= _startTime && 
                _records[i].timestamp <= _endTime) {
                hasMore = true;
                break;
            }
            i++;
        }
        
        // Build result array
        filtered = new DataStructures.RecordMetadata[](matchCount);
        uint256 resultIndex = 0;
        
        for (i = startIndex; i < _records.length && resultIndex < matchCount; i++) {
            if (_records[i].isActive && 
                _records[i].timestamp >= _startTime && 
                _records[i].timestamp <= _endTime) {
                filtered[resultIndex++] = _records[i];
            }
        }
        
        return (filtered, hasMore);
    }
    
    /**
     * @notice Safe batch processor to prevent gas limit issues
     * @param _batchSize Size of batch to process
     * @param _maxGas Maximum gas to use
     * @return processed Number of items processed
     * @return shouldContinue Whether more processing is needed
     */
    function safeBatchProcess(
        uint256 _batchSize,
        uint256 _maxGas
    ) internal view returns (
        uint256 processed,
        bool shouldContinue
    ) {
        uint256 gasStart = gasleft();
        uint256 gasPerItem = 50000; // Estimated gas per item
        
        // Calculate safe batch size based on remaining gas
        uint256 safeSize = (_maxGas - (gasStart - gasleft())) / gasPerItem;
        
        if (safeSize < _batchSize) {
            processed = safeSize;
            shouldContinue = true;
        } else {
            processed = _batchSize;
            shouldContinue = false;
        }
        
        return (processed, shouldContinue);
    }
}